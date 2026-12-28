// Its own Redis database (14, shared with the other queue files, which never empty it): auth.e2e-spec empties 15.
vi.hoisted(() => {
  process.env.REDIS_URL = process.env.TEST_QUEUE_REDIS_URL ?? 'redis://localhost:6379/14';
});

import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  type CreateEventRequest,
  DiscoverListSchema,
  EventListSchema,
  type EventSummary,
  MeStatsSchema,
} from '@equeue/contracts';
import { bookings, type DbHandle } from '@equeue/db';
import { DISCOVER_RULES, SEARCH_LIMITS, uuidv7 } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { RedisService } from '../src/redis/redis.service.js';
import { TestUsers } from './support/test-users.js';

// F7: search, discover and profile numbers. Real Postgres and Redis; jobs are dropped. Every name carries a random
// tag so other events in the dev database never match. Everything made here is deleted afterwards.

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
const NOOP_JOBS = {
  persistBooking: () => Promise.resolve(),
  bookingStatus: () => Promise.resolve(),
  eventClosed: () => Promise.resolve(),
  notifyQueueOpen: () => Promise.resolve(),
};
/** A spot in the Southern Ocean: no real event in the dev database is near it. */
const HERE = { lat: -60, lng: 10 };

describe('search, discover and stats (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let testUsers: TestUsers;
  let host: { id: string; cookie: string };
  let visitor: { id: string; cookie: string };
  const tag = `zq${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JobsService)
      .useValue(NOOP_JOBS)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    testUsers = new TestUsers(app);
    host = await testUsers.signedIn('Test Host');
    visitor = await testUsers.signedIn('Visitor');
    const redis = app.get(RedisService).client;
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await testUsers.cleanup();
    await app.close();
  });

  async function newEvent(overrides: Partial<CreateEventRequest> = {}): Promise<EventSummary> {
    const body: CreateEventRequest = {
      name: `Clinic ${tag}`,
      startsAt: inHours(24),
      place: 'Room 2',
      maxPartySize: 4,
      intent: 'publish',
      queueOpens: 'now',
      ...overrides,
    };
    return (await request(server).post('/events').set('Cookie', host.cookie).send(body).expect(201)).body as EventSummary;
  }

  const search = async (q: string, cookie = visitor.cookie) =>
    EventListSchema.parse((await request(server).get('/events').query({ q }).set('Cookie', cookie).expect(200)).body);
  const discover = async (query: Record<string, number> = {}, cookie = visitor.cookie) =>
    DiscoverListSchema.parse((await request(server).get('/events/discover').query(query).set('Cookie', cookie).expect(200)).body);

  describe('GET /events?q=', () => {
    it('finds events by part of the name or place, any case, and by the start of the code', async () => {
      const byName = await newEvent({ name: `Eye camp ${tag}` });
      const byPlace = await newEvent({ name: 'Blood drive', place: `Hall ${tag.toUpperCase()}` });
      const saved = await newEvent({ name: `Later ${tag}`, queueOpens: 'scheduled', queueOpensAt: inHours(2) });
      await newEvent({ name: `Draft ${tag}`, intent: 'draft' });

      const ids = (await search(tag.toUpperCase().slice(0, 6))).map((e) => e.id);
      expect(ids).toEqual(expect.arrayContaining([byName.id, byPlace.id, saved.id]));
      expect(ids).toHaveLength(3); // never the draft

      const byCode = await search(byName.code.slice(0, 4).toLowerCase());
      expect(byCode.map((e) => e.id)).toContain(byName.id);
      expect((await search(byName.code))[0]?.id).toBe(byName.id);
    });

    it('still finds an event with a typo, but ranks real substring matches first', async () => {
      const coffee = await newEvent({ name: `Morning Coffee ${tag}`, place: 'Hall 1' });
      const clinic = await newEvent({ name: `Eye Clinic ${tag}`, place: `Room ${tag}` });
      expect((await search('cofee')).map((e) => e.id)).toContain(coffee.id);
      expect((await search('clinc')).map((e) => e.id)).toContain(clinic.id);
      expect((await search('dental')).some((e) => e.id === clinic.id)).toBe(false);

      // "coffee" is a substring of one name and only close to the other: the substring match comes first.
      const cafe = await newEvent({ name: `Coffe shop ${tag}` });
      const ranked = (await search('coffee')).map((e) => e.id).filter((id) => id === coffee.id || id === cafe.id);
      expect(ranked).toEqual([coffee.id, cafe.id]);
    });

    it('matches 1-2 characters only as contained text, never fuzzily', async () => {
      const event = await newEvent({ name: `Qx ${tag}` });
      expect((await search('qx')).map((e) => e.id)).toContain(event.id);
      expect((await search('qz')).some((e) => e.id === event.id)).toBe(false);
    });

    it('treats % and _ as plain characters', async () => {
      await newEvent({ name: `Sale ${tag}` });
      // A lone % would match every name if it were a wildcard (too short to be compared fuzzily).
      expect((await search('%')).some((e) => e.name === `Sale ${tag}`)).toBe(false);
      expect(await search('_')).not.toContainEqual(expect.objectContaining({ name: `Sale ${tag}` }));
    });

    it('lists open events for an empty query', async () => {
      const open = await newEvent({ name: `Open ${tag}` });
      const results = await search('');
      expect(results.every((e) => ['open', 'live', 'paused'].includes(e.status))).toBe(true);
      // The dev database may hold more than one page of open events: only check ours when the page has room.
      if (results.length < 30) expect(results.map((e) => e.id)).toContain(open.id);
    });

    it('limits one person, counting search and discover together', async () => {
      const busy = await testUsers.signedIn('Busy typer');
      for (let i = 0; i < SEARCH_LIMITS.perUser.max - 1; i++) await request(server).get('/events').query({ q: tag }).set('Cookie', busy.cookie).expect(200);
      await request(server).get('/events/discover').set('Cookie', busy.cookie).expect(200);
      const refused = await request(server).get('/events').query({ q: tag }).set('Cookie', busy.cookie).expect(429);
      expect(refused.body.code).toBe('RATE_LIMITED');
    });

    it('needs a session', async () => {
      await request(server).get('/events').expect(401);
    });
  });

  describe('GET /events/discover', () => {
    it('suggests nearby events only with a location, closest first, never your own or ones you are in', async () => {
      const close = await newEvent({ name: `Close ${tag}`, lat: HERE.lat + 0.01, lng: HERE.lng });
      const further = await newEvent({ name: `Further ${tag}`, lat: HERE.lat + 0.05, lng: HERE.lng });
      const far = await newEvent({ name: `Far ${tag}`, lat: HERE.lat + 1, lng: HERE.lng });
      const joined = await newEvent({ name: `Joined ${tag}`, lat: HERE.lat, lng: HERE.lng });
      await request(server).post(`/events/by-code/${joined.code}/bookings`).set('Cookie', visitor.cookie).send({ partySize: 1 }).expect(201);

      const near = (await discover(HERE)).filter((e) => e.reason === 'nearby');
      expect(near.map((e) => e.id)).toEqual([close.id, further.id]);
      expect(near[0]?.distanceKm).toBeCloseTo(1.1, 0);
      expect((await discover()).some((e) => e.id === close.id || e.id === far.id)).toBe(false);
      // The host does not get their own events suggested.
      expect((await discover(HERE, host.cookie)).some((e) => e.id === close.id)).toBe(false);
    });

    it('suggests a long queue as trending and a saved event opening soon', async () => {
      const busy = await newEvent({ name: `Busy ${tag}` });
      for (let i = 0; i < DISCOVER_RULES.trendingInQueue; i++) {
        const person = await testUsers.signedIn('Crowd');
        await request(server).post(`/events/by-code/${busy.code}/bookings`).set('Cookie', person.cookie).send({ partySize: 1 }).expect(201);
      }
      const soon = await newEvent({ name: `Soon ${tag}`, queueOpens: 'scheduled', queueOpensAt: inHours(3) });
      const later = await newEvent({ name: `Later ${tag}`, startsAt: inHours(24 * 7), queueOpens: 'scheduled', queueOpensAt: inHours(24 * 6) });

      const list = await discover();
      expect(list.find((e) => e.id === busy.id)).toMatchObject({ reason: 'trending', inQueue: DISCOVER_RULES.trendingInQueue });
      expect(list.find((e) => e.id === soon.id)).toMatchObject({ reason: 'soon' });
      expect(list.some((e) => e.id === later.id)).toBe(false);
    });

    it('refuses half a location', async () => {
      await request(server).get('/events/discover').query({ lat: 8.5 }).set('Cookie', visitor.cookie).expect(400);
    });
  });

  describe('GET /me/stats', () => {
    it('counts bookings, attended and no-shows from Postgres, and hosted events without drafts', async () => {
      const person = await testUsers.signedIn('Regular');
      const empty = MeStatsSchema.parse((await request(server).get('/me/stats').set('Cookie', person.cookie).expect(200)).body);
      expect(empty).toEqual({ bookings: 0, attended: 0, noShows: 0, hosted: 0 });

      const events = await Promise.all([newEvent(), newEvent(), newEvent(), newEvent()]);
      const statuses = ['served', 'served', 'no_show', 'left'] as const;
      await app
        .get<DbHandle>(DB_HANDLE)
        .db.insert(bookings)
        .values(
          statuses.map((status, i) => ({
            id: uuidv7(Date.now(), randomBytes(10)),
            eventId: events[i]!.id,
            userId: person.id,
            status,
            partySize: 1,
            seq: i + 1,
          })),
        );
      const stats = MeStatsSchema.parse((await request(server).get('/me/stats').set('Cookie', person.cookie).expect(200)).body);
      expect(stats).toEqual({ bookings: 4, attended: 2, noShows: 1, hosted: 0 });

      const hostStats = MeStatsSchema.parse((await request(server).get('/me/stats').set('Cookie', host.cookie).expect(200)).body);
      expect(hostStats.hosted).toBeGreaterThanOrEqual(4);
    });
  });
});
