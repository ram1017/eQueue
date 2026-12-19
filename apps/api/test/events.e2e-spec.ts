import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventListSchema, EventSummarySchema, HostEventSchema, type CreateEventRequest } from '@equeue/contracts';
import { EVENT_CODE_ALPHABET } from '@equeue/domain';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { EventsService } from '../src/events/events.service.js';
import { TestUsers } from './support/test-users.js';

// Real Postgres (infra/docker-compose.yml, migrations applied). Users and events made here are deleted afterwards.
const HOUR = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

function eventRequest(overrides: Partial<CreateEventRequest> = {}): CreateEventRequest {
  return {
    name: 'Temple darshan',
    startsAt: inHours(24),
    place: 'Main hall',
    maxPartySize: 4,
    intent: 'publish',
    queueOpens: 'now',
    ...overrides,
  };
}

describe('events (e2e)', () => {
  let app: INestApplication<App>;
  let server: App;
  let testUsers: TestUsers;
  let host: { id: string; cookie: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
    testUsers = new TestUsers(app);
    host = await testUsers.signedIn();
  });

  afterAll(async () => {
    await testUsers.cleanup();
    await app.close();
  });

  const create = (body: object, cookie = host.cookie) => request(server).post('/events').set('Cookie', cookie).send(body);

  describe('POST /events', () => {
    it('opens a queue now: status open, a 6-character code', async () => {
      const res = await create(eventRequest()).expect(201);
      const event = EventSummarySchema.parse(res.body);
      expect(event).toMatchObject({ name: 'Temple darshan', venue: 'Main hall', status: 'open', maxGroupSize: 4, inQueue: 0 });
      expect(event.code).toMatch(new RegExp(`^[${EVENT_CODE_ALPHABET}]{6}$`));
    });

    it('saves for later with the planned opening time', async () => {
      const queueOpensAt = inHours(20);
      const res = await create(eventRequest({ queueOpens: 'scheduled', queueOpensAt })).expect(201);
      expect(res.body).toMatchObject({ status: 'scheduled', queueOpensAt });
    });

    it('keeps a draft as a draft', async () => {
      const res = await create(eventRequest({ intent: 'draft' })).expect(201);
      expect(res.body).toMatchObject({ status: 'draft' });
    });

    it('refuses a start time in the past with 400 STARTS_IN_PAST', async () => {
      const res = await create(eventRequest({ startsAt: inHours(-1) })).expect(400);
      expect(res.body).toMatchObject({ code: 'STARTS_IN_PAST' });
    });

    it('refuses a broken request with 400 VALIDATION_FAILED', async () => {
      const res = await create({ ...eventRequest(), lat: 12.9 }).expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('needs a session', async () => {
      await request(server).post('/events').send(eventRequest()).expect(401);
    });
  });

  describe('codes', () => {
    it('draws a new code when the first one is taken', async () => {
      const taken = EventSummarySchema.parse((await create(eventRequest()).expect(201)).body).code;
      // A random source that first spells the taken code, then something else.
      const values = taken.split('').map((char) => (EVENT_CODE_ALPHABET.indexOf(char) + 0.5) / EVENT_CODE_ALPHABET.length);
      const random = () => values.shift() ?? Math.random();
      const event = await app.get(EventsService).create(host.id, eventRequest(), random);
      expect(event.code).not.toBe(taken);
    });
  });

  describe('GET /me/events and GET /me/events/:id', () => {
    it("lists only the host's own events, soonest first", async () => {
      const other = await testUsers.signedIn('Other Host');
      const later = EventSummarySchema.parse((await create(eventRequest({ name: 'Later one', startsAt: inHours(48) }), other.cookie).expect(201)).body);
      const sooner = EventSummarySchema.parse((await create(eventRequest({ name: 'Sooner one', startsAt: inHours(2) }), other.cookie).expect(201)).body);

      const res = await request(server).get('/me/events').set('Cookie', other.cookie).expect(200);
      expect(EventListSchema.parse(res.body).map((event) => event.id)).toEqual([sooner.id, later.id]);
    });

    it('gives the host the details, and answers 404 to anyone else', async () => {
      const made = EventSummarySchema.parse(
        (await create(eventRequest({ lat: 12.97, lng: 77.59, minPerPerson: 3, description: 'Shoes off' })).expect(201)).body,
      );
      const res = await request(server).get(`/me/events/${made.id}`).set('Cookie', host.cookie).expect(200);
      expect(HostEventSchema.parse(res.body)).toMatchObject({ lat: 12.97, lng: 77.59, minPerPerson: 3, description: 'Shoes off', queue: [] });

      const stranger = await testUsers.signedIn('Stranger');
      const refused = await request(server).get(`/me/events/${made.id}`).set('Cookie', stranger.cookie).expect(404);
      expect(refused.body).toMatchObject({ code: 'EVENT_NOT_FOUND' });
    });
  });

  describe('PUT /events/:id', () => {
    it('edits a draft and can publish it', async () => {
      const draft = EventSummarySchema.parse((await create(eventRequest({ intent: 'draft' })).expect(201)).body);
      const res = await request(server)
        .put(`/events/${draft.id}`)
        .set('Cookie', host.cookie)
        .send(eventRequest({ name: 'Renamed', queueOpens: 'scheduled', queueOpensAt: inHours(12) }))
        .expect(200);
      expect(HostEventSchema.parse(res.body)).toMatchObject({ id: draft.id, code: draft.code, name: 'Renamed', status: 'scheduled' });
    });

    it('refuses to edit an event that is no longer a draft with 409 NOT_A_DRAFT', async () => {
      const open = EventSummarySchema.parse((await create(eventRequest()).expect(201)).body);
      const res = await request(server).put(`/events/${open.id}`).set('Cookie', host.cookie).send(eventRequest()).expect(409);
      expect(res.body).toMatchObject({ code: 'NOT_A_DRAFT' });
    });

    it("answers 404 for someone else's draft", async () => {
      const draft = EventSummarySchema.parse((await create(eventRequest({ intent: 'draft' })).expect(201)).body);
      const stranger = await testUsers.signedIn('Stranger');
      await request(server).put(`/events/${draft.id}`).set('Cookie', stranger.cookie).send(eventRequest()).expect(404);
    });
  });
});
