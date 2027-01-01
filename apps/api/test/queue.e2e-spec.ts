// Its own Redis database (14): auth.e2e-spec empties database 15 while other files run. Set before the app loads.
vi.hoisted(() => {
  process.env.REDIS_URL = process.env.TEST_QUEUE_REDIS_URL ?? 'redis://localhost:6379/14';
});

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  BookingSummarySchema,
  type CreateEventRequest,
  EventListSchema,
  EventPageSchema,
  type EventSummary,
  HostEventSchema,
  MyBookingsResponseSchema,
  type PersistBookingJob,
} from '@equeue/contracts';
import { bookings, type DbHandle } from '@equeue/db';
import { JOIN_LIMITS } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { RedisService } from '../src/redis/redis.service.js';
import { TestUsers } from './support/test-users.js';

// Real Postgres and Redis (infra/docker-compose.yml). SQS is replaced by a list: these tests check what the API sends;
// apps/worker has its own tests for saving it. Users, events and bookings made here are deleted afterwards.

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

class CapturingJobs {
  readonly sent: PersistBookingJob[] = [];
  persistBooking(job: PersistBookingJob): Promise<void> {
    this.sent.push(job);
    return Promise.resolve();
  }
  bookingStatus(): Promise<void> {
    return Promise.resolve();
  }
}

describe('queue: event page, join, bookings, notify (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let testUsers: TestUsers;
  let host: { id: string; cookie: string };
  const jobs = new CapturingJobs();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JobsService)
      .useValue(jobs)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    testUsers = new TestUsers(app);
    host = await testUsers.signedIn('Test Host');
    // Every request comes from 127.0.0.1: clear per-IP counters left by an earlier run.
    const redis = app.get(RedisService).client;
    const keys = await redis.keys('rl:*:ip:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await testUsers.cleanup();
    await app.close();
  });

  async function createEvent(overrides: Partial<CreateEventRequest> = {}): Promise<EventSummary> {
    const body: CreateEventRequest = {
      name: 'Temple darshan',
      startsAt: inHours(24),
      place: 'Main hall',
      maxPartySize: 4,
      intent: 'publish',
      queueOpens: 'now',
      ...overrides,
    };
    const res = await request(server).post('/events').set('Cookie', host.cookie).send(body).expect(201);
    return res.body as EventSummary;
  }

  const join = (cookie: string, code: string, partySize = 1) =>
    request(server).post(`/events/by-code/${code}/bookings`).set('Cookie', cookie).send({ partySize });

  describe('GET /events/by-code/:code', () => {
    it('shows an open event to a visitor, in any letter case', async () => {
      const event = await createEvent({ description: 'Bring your ticket' });
      const visitor = await testUsers.signedIn('Visitor');
      const res = await request(server).get(`/events/by-code/${event.code.toLowerCase()}`).set('Cookie', visitor.cookie).expect(200);
      expect(EventPageSchema.parse(res.body)).toMatchObject({
        id: event.id,
        status: 'open',
        inQueue: 0,
        description: 'Bring your ticket',
        notify: false,
        myBookingId: null,
      });
    });

    it('hides drafts and unknown codes behind the same 404', async () => {
      const draft = await createEvent({ intent: 'draft' });
      const visitor = await testUsers.signedIn('Visitor');
      for (const code of [draft.code, 'ZZZZZZ', 'not-a-code']) {
        const res = await request(server).get(`/events/by-code/${code}`).set('Cookie', visitor.cookie).expect(404);
        expect(res.body.code).toBe('EVENT_NOT_FOUND');
      }
    });

    it('stops answering after too many wrong codes, even for a real one', async () => {
      const event = await createEvent();
      const guesser = await testUsers.signedIn('Guesser');
      for (let i = 0; i < 20; i++) {
        await request(server).get('/events/by-code/ZZZZZZ').set('Cookie', guesser.cookie).expect(404);
      }
      const res = await request(server).get(`/events/by-code/${event.code}`).set('Cookie', guesser.cookie).expect(429);
      expect(res.body.code).toBe('RATE_LIMITED');
    });
  });

  describe('POST /events/by-code/:code/bookings', () => {
    it('puts people in line in order, sends the persist job, and shows them to the host', async () => {
      const event = await createEvent();
      const first = await testUsers.signedIn('Asha');
      const second = await testUsers.signedIn('Ravi');

      const a = BookingSummarySchema.parse((await join(first.cookie, event.code, 2).expect(201)).body);
      const b = BookingSummarySchema.parse((await join(second.cookie, event.code).expect(201)).body);
      expect(a).toMatchObject({ status: 'waiting', partySize: 2, ahead: 0, aheadAtJoin: 0, event: { id: event.id } });
      expect(b).toMatchObject({ ahead: 2, aheadAtJoin: 2 }); // a party of 2 is 2 people

      const sentA = jobs.sent.find((job) => job.bookingId === a.id);
      const sentB = jobs.sent.find((job) => job.bookingId === b.id);
      expect(sentA).toMatchObject({ eventId: event.id, userId: first.id, partySize: 2, joinedAt: a.joinedAt });
      expect(sentB!.seq).toBeGreaterThan(sentA!.seq);

      // No Postgres row yet (the job was not handled): the booking is still readable, from Redis.
      const read = await request(server).get(`/bookings/${a.id}`).set('Cookie', first.cookie).expect(200);
      expect(BookingSummarySchema.parse(read.body)).toMatchObject({ id: a.id, ahead: 0, aheadAtJoin: 0 });

      const page = await request(server).get(`/events/by-code/${event.code}`).set('Cookie', first.cookie).expect(200);
      expect(page.body).toMatchObject({ inQueue: 3, myBookingId: a.id });

      const hostView = HostEventSchema.parse(
        (await request(server).get(`/me/events/${event.id}`).set('Cookie', host.cookie).expect(200)).body,
      );
      expect(hostView.inQueue).toBe(3);
      expect(hostView.queue).toMatchObject([
        { bookingId: a.id, position: 1, name: 'Asha', partySize: 2 },
        { bookingId: b.id, position: 2, name: 'Ravi', partySize: 1 },
      ]);
      const mine = EventListSchema.parse((await request(server).get('/me/events').set('Cookie', host.cookie).expect(200)).body);
      expect(mine.find((e) => e.id === event.id)?.inQueue).toBe(3);
    });

    it('takes a booking for 100 when the host allows it: the next person has 100 people ahead', async () => {
      const event = await createEvent({ maxPartySize: 100 });
      const [big, next] = [await testUsers.signedIn('Big'), await testUsers.signedIn('Next')];
      expect((await join(big.cookie, event.code, 101).expect(422)).body.code).toBe('PARTY_TOO_LARGE');
      await join(big.cookie, event.code, 100).expect(201);
      expect((await join(next.cookie, event.code).expect(201)).body).toMatchObject({ ahead: 100, aheadAtJoin: 100 });
    });

    it('refuses a second booking, a group over the limit, a queue that is not open, and an unknown code', async () => {
      const open = await createEvent({ maxPartySize: 2 });
      const saved = await createEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      const visitor = await testUsers.signedIn('Visitor');

      const booked = (await join(visitor.cookie, open.code).expect(201)).body as { id: string };
      const again = await join(visitor.cookie, open.code).expect(409);
      expect(again.body).toMatchObject({ code: 'ALREADY_IN_QUEUE', bookingId: booked.id });

      const other = await testUsers.signedIn('Other');
      expect((await join(other.cookie, open.code, 3).expect(422)).body.code).toBe('PARTY_TOO_LARGE');
      expect((await join(other.cookie, saved.code).expect(409)).body.code).toBe('EVENT_NOT_OPEN');
      expect((await join(other.cookie, 'ZZZZZZ').expect(404)).body.code).toBe('EVENT_NOT_FOUND');
      expect((await join(other.cookie, open.code, 0).expect(400)).body.code).toBe('VALIDATION_FAILED');
    });

    it('limits join attempts per person, refused ones included', async () => {
      const saved = await createEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      const visitor = await testUsers.signedIn('Visitor');
      for (let i = 0; i < JOIN_LIMITS.perUser.max; i++) await join(visitor.cookie, saved.code).expect(409);
      expect((await join(visitor.cookie, saved.code).expect(429)).body.code).toBe('RATE_LIMITED');
    });

    it('gives 50 people joining at the same moment 50 different places', async () => {
      const event = await createEvent();
      const people = await Promise.all(Array.from({ length: 50 }, (_, i) => testUsers.signedIn(`Person ${i}`)));
      const answers = await Promise.all(people.map((person) => join(person.cookie, event.code)));
      expect(answers.map((res) => res.status)).toEqual(people.map(() => 201));
      const ahead = answers.map((res) => (res.body as { ahead: number }).ahead).sort((x, y) => x - y);
      expect(ahead).toEqual(Array.from({ length: 50 }, (_, i) => i));
      const seqs = new Set(jobs.sent.filter((job) => job.eventId === event.id).map((job) => job.seq));
      expect(seqs.size).toBe(50);
    });

    it('lets one person who taps Join many times at once in only once', async () => {
      const event = await createEvent();
      const visitor = await testUsers.signedIn('Double tapper');
      const answers = await Promise.all(Array.from({ length: 8 }, () => join(visitor.cookie, event.code)));
      expect(answers.filter((res) => res.status === 201)).toHaveLength(1);
      expect(answers.filter((res) => res.status === 409)).toHaveLength(7);
    });
  });

  describe('reading bookings', () => {
    it('lists a saved booking under Upcoming with its live position, and hides it from others', async () => {
      const event = await createEvent();
      const visitor = await testUsers.signedIn('Visitor');
      const booking = BookingSummarySchema.parse((await join(visitor.cookie, event.code).expect(201)).body);
      // What the worker does with the job.
      const job = jobs.sent.find((sent) => sent.bookingId === booking.id)!;
      await app
        .get<DbHandle>(DB_HANDLE)
        .db.insert(bookings)
        .values({ ...job, id: job.bookingId, joinedAt: new Date(job.joinedAt) });

      const upcoming = MyBookingsResponseSchema.parse(
        (await request(server).get('/me/bookings?tab=upcoming').set('Cookie', visitor.cookie).expect(200)).body,
      );
      expect(upcoming).toMatchObject([{ id: booking.id, status: 'waiting', ahead: 0, event: { code: event.code } }]);
      const past = await request(server).get('/me/bookings?tab=past').set('Cookie', visitor.cookie).expect(200);
      expect(past.body).toEqual([]);

      const stranger = await testUsers.signedIn('Stranger');
      const res = await request(server).get(`/bookings/${booking.id}`).set('Cookie', stranger.cookie).expect(404);
      expect(res.body.code).toBe('BOOKING_NOT_FOUND');
    });
  });

  describe('Notify me', () => {
    it('turns on and off for a saved event, and lists it', async () => {
      const saved = await createEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      const visitor = await testUsers.signedIn('Visitor');

      const on = await request(server).put(`/events/${saved.id}/notify`).set('Cookie', visitor.cookie).expect(200);
      expect(on.body).toEqual({ notify: true });
      await request(server).put(`/events/${saved.id}/notify`).set('Cookie', visitor.cookie).expect(200);
      const page = await request(server).get(`/events/by-code/${saved.code}`).set('Cookie', visitor.cookie).expect(200);
      expect(page.body.notify).toBe(true);
      const list = EventListSchema.parse((await request(server).get('/me/notify').set('Cookie', visitor.cookie).expect(200)).body);
      expect(list.map((e) => e.id)).toEqual([saved.id]);

      const off = await request(server).delete(`/events/${saved.id}/notify`).set('Cookie', visitor.cookie).expect(200);
      expect(off.body).toEqual({ notify: false });
      expect((await request(server).get('/me/notify').set('Cookie', visitor.cookie).expect(200)).body).toEqual([]);
    });

    it('is refused once the queue is open, and for drafts', async () => {
      const open = await createEvent();
      const draft = await createEvent({ intent: 'draft' });
      const visitor = await testUsers.signedIn('Visitor');
      const res = await request(server).put(`/events/${open.id}/notify`).set('Cookie', visitor.cookie).expect(409);
      expect(res.body.code).toBe('NOTIFY_NOT_ALLOWED');
      await request(server).put(`/events/${draft.id}/notify`).set('Cookie', visitor.cookie).expect(404);
    });
  });
});
