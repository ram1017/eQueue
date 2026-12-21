import { randomUUID } from 'node:crypto';
import type { BookingStatusJob } from '@equeue/contracts';
import { bookings, createDb, type DbHandle, eq, events, inArray, users } from '@equeue/db';
import { generateEventCode } from '@equeue/domain';
import { loadWorkerEnv } from '../src/config.js';
import { BookingStatusHandler } from '../src/handlers/booking-status.js';
import type { QueueRecord } from '../src/handlers/batch.js';

// Real Postgres (infra/docker-compose.yml, migrations applied). Rows made here are deleted afterwards.
describe('booking-status (e2e)', () => {
  let db: DbHandle;
  let handler: BookingStatusHandler;
  let eventId: string;
  const userIds: string[] = [];
  let seq = 0;

  async function newUser(): Promise<string> {
    const [user] = await db.db
      .insert(users)
      .values({ email: `worker-${randomUUID()}@example.com`, verifiedAt: new Date() })
      .returning();
    userIds.push(user!.id);
    return user!.id;
  }

  /** A saved, waiting booking (what persist-booking leaves behind). */
  async function waitingBooking(): Promise<string> {
    const id = randomUUID();
    await db.db.insert(bookings).values({ id, eventId, userId: await newUser(), partySize: 1, seq: ++seq });
    return id;
  }

  const job = (bookingId: string, status: BookingStatusJob['status'], at = new Date()): QueueRecord => ({
    id: randomUUID(),
    body: JSON.stringify({ bookingId, status, at: at.toISOString() } satisfies BookingStatusJob),
  });
  const rowOf = async (id: string) => (await db.db.select().from(bookings).where(eq(bookings.id, id)))[0];

  beforeAll(async () => {
    db = createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: 2 });
    handler = new BookingStatusHandler(db);
    const [event] = await db.db
      .insert(events)
      .values({
        hostId: await newUser(),
        code: generateEventCode(),
        name: 'Status test',
        place: 'Hall',
        startsAt: new Date(Date.now() + 60 * 60 * 1000),
        status: 'live',
        maxPartySize: 4,
      })
      .returning();
    eventId = event!.id;
  });

  afterAll(async () => {
    await db.db.delete(bookings).where(eq(bookings.eventId, eventId));
    await db.db.delete(events).where(eq(events.id, eventId));
    await db.db.delete(users).where(inArray(users.id, userIds));
    await db.close();
  });

  it('moves a booking to called, then served, with the times', async () => {
    const id = await waitingBooking();
    const calledAt = new Date(Date.now() - 60_000);
    const servedAt = new Date();
    expect(await handler.handle([job(id, 'called', calledAt)])).toEqual({ failedIds: [] });
    expect(await handler.handle([job(id, 'served', servedAt)])).toEqual({ failedIds: [] });
    expect(await rowOf(id)).toMatchObject({ status: 'served', calledAt, servedAt });
  });

  it('treats a repeat, and a late "called" after "served", as done', async () => {
    const id = await waitingBooking();
    await handler.handle([job(id, 'called'), job(id, 'served')]);
    expect(await handler.handle([job(id, 'served'), job(id, 'called')])).toEqual({ failedIds: [] });
    expect((await rowOf(id))!.status).toBe('served');
  });

  it('retries "served" that arrives before "called", and a booking not saved yet', async () => {
    const id = await waitingBooking();
    const early = job(id, 'served');
    const missing = job(randomUUID(), 'called');
    const garbled = { id: 'm-garbled', body: 'not json' };
    expect((await handler.handle([early, missing, garbled])).failedIds.sort()).toEqual([early.id, missing.id, 'm-garbled'].sort());
    expect((await rowOf(id))!.status).toBe('waiting');

    await handler.handle([job(id, 'called')]);
    expect(await handler.handle([early])).toEqual({ failedIds: [] });
    expect((await rowOf(id))!.status).toBe('served');
  });

  it('ends a waiting booking as left or no-show', async () => {
    const left = await waitingBooking();
    const noShow = await waitingBooking();
    expect(await handler.handle([job(left, 'left'), job(noShow, 'no_show')])).toEqual({ failedIds: [] });
    expect((await rowOf(left))!.status).toBe('left');
    expect((await rowOf(noShow))!.status).toBe('no_show');
  });
});
