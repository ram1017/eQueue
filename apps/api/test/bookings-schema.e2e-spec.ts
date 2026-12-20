import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type DbHandle, bookings, eq, events } from '@equeue/db';
import { generateEventCode } from '@equeue/domain';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { DB_HANDLE } from '../src/database/database.module.js';
import { TestUsers } from './support/test-users.js';

// Real Postgres (infra/docker-compose.yml, migrations applied). The worker's inserts rely on these rules.
describe('bookings table (e2e)', () => {
  let app: INestApplication;
  let db: DbHandle['db'];
  let testUsers: TestUsers;
  let eventId: string;
  let userId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db = app.get<DbHandle>(DB_HANDLE).db;
    testUsers = new TestUsers(app);
    const host = await testUsers.signedIn();
    userId = (await testUsers.signedIn('Visitor')).id;
    const [event] = await db
      .insert(events)
      .values({
        hostId: host.id,
        code: generateEventCode(),
        name: 'Rejoin test',
        place: 'Hall',
        startsAt: new Date(Date.now() + 60 * 60 * 1000),
        status: 'live',
        maxPartySize: 4,
      })
      .returning();
    if (!event) throw new Error('No event');
    eventId = event.id;
  });

  afterAll(async () => {
    await db.delete(bookings).where(eq(bookings.eventId, eventId));
    await testUsers.cleanup();
    await app.close();
  });

  const book = (seq: number, status: 'waiting' | 'called' | 'left' = 'waiting') =>
    db.insert(bookings).values({ id: randomUUID(), eventId, userId, partySize: 1, seq, status });

  it('allows one active booking per person per event, and a new one after the last ended', async () => {
    await book(1);
    // A second active booking in the same event is refused, whether waiting or called.
    await expect(book(2)).rejects.toThrow();
    await expect(book(2, 'called')).rejects.toThrow();

    // The person leaves, then joins again: a new row at the back of the line.
    await db.update(bookings).set({ status: 'left' }).where(eq(bookings.eventId, eventId));
    await book(3);

    const rows = await db.select().from(bookings).where(eq(bookings.eventId, eventId));
    expect(rows.map((row) => row.status).sort()).toEqual(['left', 'waiting']);
  });
});
