// Its own Redis database (14, shared with the other queue files, which never empty it): auth.e2e-spec empties 15.
vi.hoisted(() => {
  process.env.REDIS_URL = process.env.TEST_QUEUE_REDIS_URL ?? 'redis://localhost:6379/14';
});

import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  type BookingStatusJob,
  BookingSummarySchema,
  type CreateEventRequest,
  type EventClosedJob,
  type EventSummary,
  type HostEvent,
  HostEventSchema,
  MeSchema,
  type NotifyQueueOpenJob,
} from '@equeue/contracts';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { queueKeys } from '../src/queue/queue-keys.js';
import { RedisService } from '../src/redis/redis.service.js';
import { TestUsers } from './support/test-users.js';

// The host console (F5): open, pause, resume, close, no-show, remove, and its live feed. Real Postgres and Redis; SQS
// is replaced by lists (apps/worker tests what the jobs do). Everything made here is deleted afterwards.

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

class CapturingJobs {
  readonly statuses: BookingStatusJob[] = [];
  readonly closed: EventClosedJob[] = [];
  readonly opened: NotifyQueueOpenJob[] = [];
  persistBooking = () => Promise.resolve();
  bookingStatus = (job: BookingStatusJob) => Promise.resolve(void this.statuses.push(job));
  eventClosed = (job: EventClosedJob) => Promise.resolve(void this.closed.push(job));
  notifyQueueOpen = (job: NotifyQueueOpenJob) => Promise.resolve(void this.opened.push(job));
}

/** Reads a Server-Sent Events response one `event` (HostEvent) at a time; pings are skipped. */
function hostEvents(response: Response) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return async function next(): Promise<HostEvent | null> {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const lines = buffer.slice(0, end).split('\n');
        buffer = buffer.slice(end + 2);
        const data = lines.find((line) => line.startsWith('data: '));
        if (lines.includes('event: event') && data) return HostEventSchema.parse(JSON.parse(data.slice(6)));
        continue;
      }
      const { value, done } = await reader.read();
      if (done) return null;
      buffer += decoder.decode(value, { stream: true });
    }
  };
}

describe('host console (e2e)', () => {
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

  async function newEvent(overrides: Partial<CreateEventRequest> = {}): Promise<EventSummary> {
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
    return (await request(server).post('/events').set('Cookie', host.cookie).send(body).expect(201)).body as EventSummary;
  }

  const join = (cookie: string, code: string, partySize = 1) =>
    request(server).post(`/events/by-code/${code}/bookings`).set('Cookie', cookie).send({ partySize });

  async function joined(code: string, partySize = 1) {
    const person = await testUsers.signedIn('Visitor');
    const res = await join(person.cookie, code, partySize).expect(201);
    return { ...person, booking: BookingSummarySchema.parse(res.body) };
  }

  const booking = async (who: { cookie: string; booking: { id: string } }) =>
    BookingSummarySchema.parse((await request(server).get(`/bookings/${who.booking.id}`).set('Cookie', who.cookie).expect(200)).body);

  const act = (eventId: string, action: string, cookie = host.cookie) =>
    request(server).post(`/events/${eventId}/${action}`).set('Cookie', cookie);

  const hostView = async (res: request.Response) => HostEventSchema.parse(res.body);

  describe('open queue and Notify me', () => {
    it('asks a phone account for an email before Notify me, and keeps it', async () => {
      const saved = await newEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      const phone = await testUsers.signedIn('Phone person', 'phone');
      expect(MeSchema.parse((await request(server).get('/me').set('Cookie', phone.cookie).expect(200)).body).notifyEmail).toBeNull();

      const refused = await request(server).put(`/events/${saved.id}/notify`).set('Cookie', phone.cookie).expect(409);
      expect(refused.body.code).toBe('NOTIFY_EMAIL_REQUIRED');

      await request(server).put('/me/notify-email').set('Cookie', phone.cookie).send({ email: 'not-an-email' }).expect(400);
      const me = await request(server).put('/me/notify-email').set('Cookie', phone.cookie).send({ email: ' Asha@Example.COM ' }).expect(200);
      expect(MeSchema.parse(me.body).notifyEmail).toBe('asha@example.com');
      await request(server).put(`/events/${saved.id}/notify`).set('Cookie', phone.cookie).expect(200, { notify: true });
    });

    it('opens a saved queue once, and sends the Notify me job', async () => {
      const saved = await newEvent({ queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      const stranger = await testUsers.signedIn('Stranger');
      expect((await act(saved.id, 'open-queue', stranger.cookie).expect(404)).body.code).toBe('EVENT_NOT_FOUND');

      const opened = await hostView(await act(saved.id, 'open-queue').expect(200));
      expect(opened).toMatchObject({ status: 'open', queue: [], served: 0, noShows: 0, paceMinutes: 2 });
      expect(jobs.opened).toContainEqual({ eventId: saved.id });
      expect((await act(saved.id, 'open-queue').expect(409)).body.code).toBe('INVALID_TRANSITION');

      // Visitors see it open at once (the event cache was cleared) and can join.
      await joined(saved.code);
    });
  });

  describe('pause and resume', () => {
    it('stops serving and hides waits while paused, but still lets people join', async () => {
      const event = await newEvent();
      const a = await joined(event.code);
      expect((await act(event.id, 'pause').expect(409)).body.code).toBe('INVALID_TRANSITION');
      await act(event.id, 'start').expect(200);
      await act(event.id, 'next').expect(200);
      const b = await joined(event.code);

      const paused = await hostView(await act(event.id, 'pause').expect(200));
      expect(paused).toMatchObject({ status: 'paused', nowServing: { bookingId: a.booking.id } });
      expect((await act(event.id, 'next').expect(409)).body.code).toBe('INVALID_TRANSITION');
      expect((await act(event.id, 'no-show').expect(409)).body.code).toBe('INVALID_TRANSITION');
      expect(await booking(b)).toMatchObject({ status: 'waiting', ahead: 1, etaMinutes: null, event: { status: 'paused' } });
      await joined(event.code);

      expect((await hostView(await act(event.id, 'resume').expect(200))).status).toBe('live');
      expect(await booking(b)).toMatchObject({ ahead: 1, etaMinutes: 2 });
      expect((await act(event.id, 'resume').expect(409)).body.code).toBe('INVALID_TRANSITION');
    });
  });

  describe('no-show and remove', () => {
    it('ends the called party as a no-show, who may join again', async () => {
      const event = await newEvent();
      const a = await joined(event.code, 3);
      await act(event.id, 'start').expect(200);
      expect((await act(event.id, 'no-show').expect(409)).body.code).toBe('NOBODY_CALLED');
      await act(event.id, 'next').expect(200);

      const after = await hostView(await act(event.id, 'no-show').expect(200));
      expect(after).toMatchObject({ nowServing: null, noShows: 3, served: 0, inQueue: 0 });
      expect(await booking(a)).toMatchObject({ status: 'no_show', ahead: null });
      expect(jobs.statuses).toContainEqual(expect.objectContaining({ bookingId: a.booking.id, status: 'no_show' }));
      await join(a.cookie, event.code).expect(201);
    });

    it('takes a waiting party out of the line, only once, and only from this event', async () => {
      const event = await newEvent();
      const a = await joined(event.code, 2);
      const b = await joined(event.code);
      const removed = await hostView(await act(event.id, `queue/${a.booking.id}/remove`).expect(200));
      expect(removed.queue.map((entry) => entry.bookingId)).toEqual([b.booking.id]);
      expect(removed).toMatchObject({ inQueue: 1, noShows: 2 });
      expect(await booking(a)).toMatchObject({ status: 'no_show' });
      expect(await booking(b)).toMatchObject({ ahead: 0 });
      expect((await act(event.id, `queue/${a.booking.id}/remove`).expect(404)).body.code).toBe('NOT_IN_QUEUE');

      const other = await newEvent();
      expect((await act(other.id, `queue/${b.booking.id}/remove`).expect(404)).body.code).toBe('NOT_IN_QUEUE');
    });
  });

  describe('admit people one by one', () => {
    const admit = (eventId: string, bookingId: string, body: object, cookie = host.cookie) =>
      act(eventId, `queue/${bookingId}/admit`, cookie).send(body);

    it('ticks each person of the party being served, and the people behind see the number drop', async () => {
      const event = await newEvent();
      const vivek = await joined(event.code, 3);
      const asha = await joined(event.code);
      await act(event.id, 'start').expect(200);
      const first = await hostView(await act(event.id, 'next').expect(200));
      expect(first.nowServing).toMatchObject({ partySize: 3, admitted: [] });
      expect(await booking(asha)).toMatchObject({ ahead: 3, etaMinutes: 6 });

      const ticked = await hostView(await admit(event.id, vivek.booking.id, { person: 2, admitted: true }).expect(200));
      expect(ticked).toMatchObject({ inQueue: 3, nowServing: { bookingId: vivek.booking.id, partySize: 3, admitted: [2] } });
      expect(await booking(asha)).toMatchObject({ ahead: 2, etaMinutes: 4 });
      expect(await booking(vivek)).toMatchObject({ status: 'called', partySize: 3 });
      expect((await act(event.id, 'no-show').expect(409)).body.code).toBe('ALREADY_ADMITTED');

      const undone = await hostView(await admit(event.id, vivek.booking.id, { person: 2, admitted: false }).expect(200));
      expect(undone.nowServing?.admitted).toEqual([]);
      for (const person of [3, 1]) await admit(event.id, vivek.booking.id, { person, admitted: true }).expect(200);

      // Next: 2 came in, 1 did not. The next party starts with nobody ticked.
      const next = await hostView(await act(event.id, 'next').expect(200));
      expect(next).toMatchObject({ served: 2, noShows: 1, nowServing: { bookingId: asha.booking.id, admitted: [] } });
      expect(await booking(vivek)).toMatchObject({ status: 'served' });
    });

    it('refuses a party that is not being served, a person who is not in it, a paused event and anyone but the host', async () => {
      const event = await newEvent();
      const a = await joined(event.code, 2);
      const b = await joined(event.code);
      const tick = { person: 1, admitted: true };
      expect((await admit(event.id, a.booking.id, tick).expect(409)).body.code).toBe('INVALID_TRANSITION');
      await act(event.id, 'start').expect(200);
      await act(event.id, 'next').expect(200);
      expect((await admit(event.id, b.booking.id, tick).expect(409)).body.code).toBe('NOBODY_CALLED');
      expect((await admit(event.id, a.booking.id, { person: 3, admitted: true }).expect(404)).body.code).toBe('NOT_IN_QUEUE');
      await admit(event.id, a.booking.id, { person: 0, admitted: true }).expect(400);
      const stranger = await testUsers.signedIn('Stranger');
      expect((await admit(event.id, a.booking.id, tick, stranger.cookie).expect(404)).body.code).toBe('EVENT_NOT_FOUND');
      await act(event.id, 'pause').expect(200);
      expect((await admit(event.id, a.booking.id, tick).expect(409)).body.code).toBe('INVALID_TRANSITION');
    });
  });

  describe('leave (visitor, F6)', () => {
    const leave = (who: { cookie: string; booking: { id: string } }) =>
      request(server).post(`/bookings/${who.booking.id}/leave`).set('Cookie', who.cookie);

    it('lets a waiting person leave: everyone behind moves up, nothing counts, and they may join again', async () => {
      const event = await newEvent();
      const a = await joined(event.code);
      const b = await joined(event.code, 2);
      expect(await booking(b)).toMatchObject({ ahead: 1 });

      const left = BookingSummarySchema.parse((await leave(a).expect(200)).body);
      expect(left).toMatchObject({ id: a.booking.id, status: 'left', ahead: null });
      expect(await booking(b)).toMatchObject({ ahead: 0 });
      expect(jobs.statuses).toContainEqual(expect.objectContaining({ bookingId: a.booking.id, status: 'left' }));

      const view = await hostView(await request(server).get(`/me/events/${event.id}`).set('Cookie', host.cookie).expect(200));
      expect(view).toMatchObject({ inQueue: 2, noShows: 0, served: 0 });
      expect(view.queue.map((entry) => entry.bookingId)).toEqual([b.booking.id]);

      expect((await leave(a).expect(409)).body.code).toBe('BOOKING_NOT_ACTIVE');
      await join(a.cookie, event.code).expect(201);
    });

    it('lets the called person leave: the slot frees and Next calls the following one', async () => {
      const event = await newEvent();
      const a = await joined(event.code);
      const b = await joined(event.code);
      await act(event.id, 'start').expect(200);
      await act(event.id, 'next').expect(200);
      expect(await booking(a)).toMatchObject({ status: 'called' });

      await leave(a).expect(200);
      const after = await hostView(await request(server).get(`/me/events/${event.id}`).set('Cookie', host.cookie).expect(200));
      expect(after).toMatchObject({ nowServing: null, served: 0, noShows: 0 });

      const next = await hostView(await act(event.id, 'next').expect(200));
      expect(next.nowServing?.bookingId).toBe(b.booking.id);
      expect(next.served).toBe(0);
    });

    it("answers 404 for someone else's booking, and 409 once the event closed", async () => {
      const event = await newEvent();
      const a = await joined(event.code);
      const stranger = await testUsers.signedIn('Stranger');
      const res = await request(server).post(`/bookings/${a.booking.id}/leave`).set('Cookie', stranger.cookie).expect(404);
      expect(res.body.code).toBe('BOOKING_NOT_FOUND');
      expect(await booking(a)).toMatchObject({ status: 'waiting' });

      await act(event.id, 'close').expect(200);
      expect((await leave(a).expect(409)).body.code).toBe('BOOKING_NOT_ACTIVE');
    });
  });

  describe('close', () => {
    it('ends everyone still in line as left, stops joins, and sends the close job', async () => {
      const event = await newEvent();
      const a = await joined(event.code);
      const b = await joined(event.code);
      await act(event.id, 'start').expect(200);
      await act(event.id, 'next').expect(200);

      const closed = await hostView(await act(event.id, 'close').expect(200));
      expect(closed).toMatchObject({ status: 'closed', queue: [], inQueue: 0 });
      expect(closed.nowServing).toBeUndefined();
      expect(await booking(a)).toMatchObject({ status: 'left', ahead: null });
      expect(await booking(b)).toMatchObject({ status: 'left', ahead: null });
      expect(jobs.closed).toContainEqual(expect.objectContaining({ eventId: event.id }));

      const late = await testUsers.signedIn('Late');
      expect((await join(late.cookie, event.code).expect(409)).body.code).toBe('EVENT_NOT_OPEN');
      expect((await act(event.id, 'close').expect(409)).body.code).toBe('INVALID_TRANSITION');
    });

    it('never leaves anyone in line when people join while it closes', async () => {
      const event = await newEvent();
      const people = await Promise.all(Array.from({ length: 20 }, () => testUsers.signedIn('Rush')));
      const [closing, ...joins] = await Promise.all([act(event.id, 'close'), ...people.map((p) => join(p.cookie, event.code))]);
      expect(closing.status).toBe(200);
      for (const res of joins) expect([201, 409]).toContain(res.status);
      const redis = app.get(RedisService).client;
      expect(await redis.zcard(queueKeys.queue(event.id))).toBe(0);
      expect(await redis.hlen(queueKeys.userBooking(event.id))).toBe(0);
      for (const res of joins.filter((r) => r.status === 201)) {
        const person = people[joins.indexOf(res)]!;
        expect(await booking({ cookie: person.cookie, booking: res.body as { id: string } })).toMatchObject({ status: 'left' });
      }
    });
  });

  describe('GET /me/events/:id/live', () => {
    it('answers 404 to anyone but the host, before any stream', async () => {
      const event = await newEvent();
      const other = await testUsers.signedIn('Other');
      expect((await request(server).get(`/me/events/${event.id}/live`).set('Cookie', other.cookie).expect(404)).body.code).toBe(
        'EVENT_NOT_FOUND',
      );
    });

    it('sends the console now, then on joins and host actions, and ends once closed', { timeout: 15_000 }, async () => {
      const event = await newEvent();
      const controller = new AbortController();
      const response = await fetch(`${baseUrl}/me/events/${event.id}/live`, { headers: { cookie: host.cookie }, signal: controller.signal });
      try {
        expect(response.status).toBe(200);
        const next = hostEvents(response);
        expect(await next()).toMatchObject({ status: 'open', inQueue: 0 });
        const a = await joined(event.code);
        expect(await next()).toMatchObject({ inQueue: 1, queue: [{ bookingId: a.booking.id }] });
        await act(event.id, 'start').expect(200);
        expect(await next()).toMatchObject({ status: 'live' });
        await act(event.id, 'next').expect(200);
        expect(await next()).toMatchObject({ inQueue: 1, nowServing: { bookingId: a.booking.id } });
        await act(event.id, 'close').expect(200);
        expect(await next()).toMatchObject({ status: 'closed' });
        expect(await next()).toBeNull();
      } finally {
        controller.abort();
      }
    });
  });
});
