// Its own Redis database (14, shared with queue.e2e-spec, which never empties it): auth.e2e-spec empties database 15.
vi.hoisted(() => {
  process.env.REDIS_URL = process.env.TEST_QUEUE_REDIS_URL ?? 'redis://localhost:6379/14';
});

import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  type BookingStatusJob,
  type BookingSummary,
  BookingSummarySchema,
  type CreateEventRequest,
  type EventSummary,
  HostEventSchema,
  MyBookingsResponseSchema,
} from '@equeue/contracts';
import { bookings, type DbHandle } from '@equeue/db';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { queueKeys } from '../src/queue/queue-keys.js';
import { RedisService } from '../src/redis/redis.service.js';
import { TestUsers } from './support/test-users.js';

// Real Postgres and Redis (infra/docker-compose.yml); SQS is replaced by a list. The app listens on a free port so the
// live stream can be read with fetch() while it stays open. Everything made here is deleted afterwards.

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

class CapturingJobs {
  readonly statuses: BookingStatusJob[] = [];
  persistBooking(): Promise<void> {
    return Promise.resolve();
  }
  bookingStatus(job: BookingStatusJob): Promise<void> {
    this.statuses.push(job);
    return Promise.resolve();
  }
}

/** Reads a Server-Sent Events response one `booking` event at a time (pings and comments are skipped). */
function bookingEvents(response: Response) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return async function next(): Promise<BookingSummary | null> {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const lines = block.split('\n');
        const data = lines.find((line) => line.startsWith('data: '));
        if (lines.includes('event: booking') && data) return BookingSummarySchema.parse(JSON.parse(data.slice(6)));
        continue;
      }
      const { value, done } = await reader.read();
      if (done) return null;
      buffer += decoder.decode(value, { stream: true });
    }
  };
}

describe('live: start, next and the tracker stream (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let baseUrl: string;
  let testUsers: TestUsers;
  let host: { id: string; cookie: string };
  const jobs = new CapturingJobs();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JobsService)
      .useValue(jobs)
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');
    server = app.getHttpServer();
    baseUrl = `http://127.0.0.1:${(server as unknown as { address(): AddressInfo }).address().port}`;
    testUsers = new TestUsers(app);
    host = await testUsers.signedIn('Test Host');
    const redis = app.get(RedisService).client;
    const keys = await redis.keys('rl:*:ip:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await testUsers.cleanup();
    await app.close();
  });

  async function openEvent(overrides: Partial<CreateEventRequest> = {}): Promise<EventSummary> {
    const body: CreateEventRequest = {
      name: 'Clinic',
      startsAt: inHours(24),
      place: 'Room 2',
      maxPartySize: 4,
      minPerPerson: 2,
      intent: 'publish',
      queueOpens: 'now',
      ...overrides,
    };
    const res = await request(server).post('/events').set('Cookie', host.cookie).send(body).expect(201);
    return res.body as EventSummary;
  }

  async function joined(code: string, partySize = 1) {
    const person = await testUsers.signedIn('Visitor');
    const res = await request(server).post(`/events/by-code/${code}/bookings`).set('Cookie', person.cookie).send({ partySize }).expect(201);
    return { ...person, booking: BookingSummarySchema.parse(res.body) };
  }

  const booking = async (who: { cookie: string; booking: BookingSummary }) =>
    BookingSummarySchema.parse(
      (await request(server).get(`/bookings/${who.booking.id}`).set('Cookie', who.cookie).expect(200)).body,
    );

  const hostAction = (eventId: string, action: 'start' | 'next', cookie = host.cookie) =>
    request(server).post(`/events/${eventId}/${action}`).set('Cookie', cookie);

  it('starts an open event once, only for its host', async () => {
    const event = await openEvent();
    const stranger = await testUsers.signedIn('Stranger');
    expect((await hostAction(event.id, 'start', stranger.cookie).expect(404)).body.code).toBe('EVENT_NOT_FOUND');

    const res = await hostAction(event.id, 'start').expect(200);
    expect(HostEventSchema.parse(res.body)).toMatchObject({ status: 'live', nowServing: null, queue: [] });
    expect((await hostAction(event.id, 'start').expect(409)).body.code).toBe('INVALID_TRANSITION');

    const saved = await openEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
    expect((await hostAction(saved.id, 'start').expect(409)).body.code).toBe('INVALID_TRANSITION');
  });

  it('gives a place before the start, and a wait once the event is live', async () => {
    const event = await openEvent();
    const first = await joined(event.code, 2);
    const second = await joined(event.code);
    expect(second.booking).toMatchObject({ ahead: 2, aheadAtJoin: 2, etaMinutes: null, arriveBy: null });

    await hostAction(event.id, 'start').expect(200);
    // 2 people ahead at the host's 2 minutes per person.
    expect(await booking(second)).toMatchObject({ status: 'waiting', ahead: 2, etaMinutes: 4, event: { status: 'live' } });
    expect(await booking(first)).toMatchObject({ ahead: 0, etaMinutes: 0 });

    const page = await request(server).get(`/events/by-code/${event.code}`).set('Cookie', first.cookie).expect(200);
    // The event page counts people too: 3 in the queue, so someone joining now waits for 3.
    expect(page.body).toMatchObject({ status: 'live', inQueue: 3, estWaitMinutes: 6 });
  });

  it('serves people one by one: Next calls the first in line and finishes the one before', async () => {
    const event = await openEvent();
    const a = await joined(event.code, 2);
    const b = await joined(event.code);
    const c = await joined(event.code);
    expect((await hostAction(event.id, 'next').expect(409)).body.code).toBe('INVALID_TRANSITION');
    await hostAction(event.id, 'start').expect(200);

    // Next 1: nobody was being served; A is called.
    let host1 = HostEventSchema.parse((await hostAction(event.id, 'next').expect(200)).body);
    expect(host1.nowServing).toMatchObject({ bookingId: a.booking.id, partySize: 2 });
    expect(host1.queue.map((entry) => [entry.bookingId, entry.position])).toEqual([
      [b.booking.id, 1],
      [c.booking.id, 2],
    ]);
    expect(await booking(a)).toMatchObject({ status: 'called', ahead: 0, etaMinutes: 0 });
    // C waits for A (2 people, being served) and B (1): 3 × 2 min.
    expect(await booking(c)).toMatchObject({ status: 'waiting', ahead: 3, etaMinutes: 6 });
    expect(host1).toMatchObject({ inQueue: 4, served: 0 });
    expect(jobs.statuses.filter((job) => job.bookingId === a.booking.id).map((job) => job.status)).toEqual(['called']);

    // Next 2: A is done, B is called. Serving A took (Next 2 − Next 1): the first timed serve sets the pace.
    host1 = HostEventSchema.parse((await hostAction(event.id, 'next').expect(200)).body);
    expect(host1.nowServing?.bookingId).toBe(b.booking.id);
    expect(host1).toMatchObject({ inQueue: 2, served: 2 }); // A was 2 people
    expect(await booking(a)).toMatchObject({ status: 'served', ahead: null, etaMinutes: null, aheadAtJoin: null });
    expect(jobs.statuses.filter((job) => job.bookingId === a.booking.id).map((job) => job.status)).toEqual([
      'called',
      'served',
    ]);
    const stats = await app.get(RedisService).client.hgetall(queueKeys.stats(event.id));
    expect(stats.samples).toBe('1');
    expect(Number(stats.avg_min)).toBeLessThan(2);

    // A can join again, at the back.
    const again = await request(server).post(`/events/by-code/${event.code}/bookings`).set('Cookie', a.cookie).send({ partySize: 1 });
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ ahead: 2, aheadAtJoin: 2 }); // B, being served, and C

    // B, C and A again; then nobody is left to serve.
    await hostAction(event.id, 'next').expect(200);
    await hostAction(event.id, 'next').expect(200);
    const last = HostEventSchema.parse((await hostAction(event.id, 'next').expect(200)).body);
    expect(last).toMatchObject({ nowServing: null, queue: [], inQueue: 0 });
    expect((await hostAction(event.id, 'next').expect(409)).body.code).toBe('QUEUE_EMPTY');
  });

  it('after Redis lost an event, a new join still goes behind everyone already saved', async () => {
    const event = await openEvent();
    const [a, b] = [await testUsers.signedIn('Saved A'), await testUsers.signedIn('Saved B')];
    await app.get<DbHandle>(DB_HANDLE).db.insert(bookings).values(
      [a, b].map((person, i) => ({ eventId: event.id, userId: person.id, seq: 41 + i, partySize: 1, status: 'waiting' as const })),
    );
    const redis = app.get(RedisService).client;
    await redis.del(queueKeys.stats(event.id), queueKeys.seq(event.id));

    const c = await joined(event.code);
    expect(await redis.hget(queueKeys.booking(c.booking.id), 'seq')).toBe('43');
  });

  it('shows the live numbers under Upcoming, and a finished booking only under Past', async () => {
    const event = await openEvent();
    const a = await joined(event.code);
    await hostAction(event.id, 'start').expect(200);
    await hostAction(event.id, 'next').expect(200);
    // The worker is replaced here, so save the row the way it would (still "waiting": status jobs are not run).
    await app.get<DbHandle>(DB_HANDLE).db.insert(bookings).values({
      id: a.booking.id,
      eventId: event.id,
      userId: a.id,
      seq: 1,
      partySize: 1,
      status: 'waiting',
      joinedAt: new Date(a.booking.joinedAt),
    });
    const upcoming = MyBookingsResponseSchema.parse(
      (await request(server).get('/me/bookings?tab=upcoming').set('Cookie', a.cookie).expect(200)).body,
    );
    // Postgres still says waiting; Redis knows A was called.
    expect(upcoming).toMatchObject([{ id: a.booking.id, status: 'called', ahead: 0 }]);

    await hostAction(event.id, 'next').expect(200);
    const after = await request(server).get('/me/bookings?tab=upcoming').set('Cookie', a.cookie).expect(200);
    expect(after.body).toEqual([]);
  });

  describe('GET /bookings/:id/live', () => {
    it('answers 404 for a booking that is not yours, before any stream', async () => {
      const event = await openEvent();
      const a = await joined(event.code);
      const other = await testUsers.signedIn('Other');
      const res = await request(server).get(`/bookings/${a.booking.id}/live`).set('Cookie', other.cookie).expect(404);
      expect(res.body.code).toBe('BOOKING_NOT_FOUND');
    });

    it("opens for the phone app's token, and refuses a made-up one", async () => {
      const event = await openEvent();
      const a = await joined(event.code);
      const url = `${baseUrl}/bookings/${a.booking.id}/live`;
      // The app sends the same session token the web keeps in its cookie, as a header.
      const token = a.cookie.replace('sid=', '');
      expect((await fetch(url, { headers: { authorization: 'Bearer made-up' } })).status).toBe(401);

      const controller = new AbortController();
      const response = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal });
      try {
        expect(response.status).toBe(200);
        expect(await bookingEvents(response)()).toMatchObject({ id: a.booking.id, status: 'waiting', ahead: 0 });
      } finally {
        controller.abort();
      }
    });

    it('sends the booking now, then each change, and ends once it is served', { timeout: 15_000 }, async () => {
      const event = await openEvent();
      await joined(event.code);
      const b = await joined(event.code);
      const controller = new AbortController();
      const response = await fetch(`${baseUrl}/bookings/${b.booking.id}/live`, {
        headers: { cookie: b.cookie },
        signal: controller.signal,
      });
      try {
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('text/event-stream');
        const next = bookingEvents(response);

        expect(await next()).toMatchObject({ status: 'waiting', ahead: 1, etaMinutes: null });
        await hostAction(event.id, 'start').expect(200);
        expect(await next()).toMatchObject({ status: 'waiting', ahead: 1, etaMinutes: 2, event: { status: 'live' } });
        // Next calls the one in front: still 1 person to wait for, so nothing new is sent until they are done.
        await hostAction(event.id, 'next').expect(200);
        await hostAction(event.id, 'next').expect(200);
        expect(await next()).toMatchObject({ status: 'called', ahead: 0, etaMinutes: 0 });
        await hostAction(event.id, 'next').expect(200);
        expect(await next()).toMatchObject({ status: 'served', ahead: null });
        // The stream ends by itself once the booking is finished.
        expect(await next()).toBeNull();
      } finally {
        controller.abort();
      }
    });
  });
});
