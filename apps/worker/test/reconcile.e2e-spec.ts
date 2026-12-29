import { randomUUID } from 'node:crypto';
import { bookings, createDb, type DbHandle, eq, eventNotify, events, inArray, users } from '@equeue/db';
import { type BookingLifecycleStatus, type EventLifecycleStatus, generateEventCode, queueKeys } from '@equeue/domain';
import { Redis } from 'ioredis';
import { loadWorkerEnv } from '../src/config.js';
import { BookingStatusHandler } from '../src/handlers/booking-status.js';
import { PersistBookingHandler } from '../src/handlers/persist-booking.js';
import { RECONCILE_RULES, ReconcileJob } from '../src/handlers/reconcile.js';

// The reconcile job against real Postgres and its own Redis database (13: nothing else uses it, so it is emptied before
// and after). The job checks every open event in Postgres, so these tests look only at the events they made.
const REDIS_URL = process.env.TEST_RECONCILE_REDIS_URL ?? 'redis://localhost:6379/13';
const minutesAgo = (minutes: number) => Date.now() - minutes * 60 * 1000;

describe('reconcile (e2e)', () => {
  let db: DbHandle;
  let redis: Redis;
  let job: ReconcileJob;
  const userIds: string[] = [];
  const eventIds: string[] = [];

  async function newUser(): Promise<string> {
    const [user] = await db.db.insert(users).values({ email: `reconcile-${randomUUID()}@example.com`, verifiedAt: new Date() }).returning();
    userIds.push(user!.id);
    return user!.id;
  }

  async function newEvent(status: EventLifecycleStatus) {
    const [event] = await db.db
      .insert(events)
      .values({ hostId: await newUser(), code: generateEventCode(), name: 'Reconcile test', place: 'Hall', startsAt: new Date(), status, maxPartySize: 4, minPerPerson: 3 })
      .returning();
    eventIds.push(event!.id);
    return event!;
  }

  async function saved(eventId: string, seq: number, status: BookingLifecycleStatus = 'waiting', partySize = 1) {
    const row = { id: randomUUID(), eventId, userId: await newUser(), partySize, seq, status, joinedAt: new Date(minutesAgo(30)) };
    await db.db.insert(bookings).values({ ...row, ...(status === 'called' && { calledAt: new Date(minutesAgo(1)) }) });
    return row;
  }

  const row = async (id: string) => (await db.db.select().from(bookings).where(eq(bookings.id, id)))[0];

  beforeAll(async () => {
    db = createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: 2 });
    redis = new Redis(REDIS_URL);
    await redis.flushdb();
    job = new ReconcileJob(db, redis, new PersistBookingHandler(db), new BookingStatusHandler(db));
  });

  afterAll(async () => {
    await redis.flushdb();
    await redis.quit();
    await db.db.delete(bookings).where(inArray(bookings.eventId, eventIds));
    await db.db.delete(eventNotify).where(inArray(eventNotify.eventId, eventIds));
    await db.db.delete(events).where(inArray(events.id, eventIds));
    await db.db.delete(users).where(inArray(users.id, userIds));
    await db.close();
  });

  it('puts a lost line back from Postgres in seq order; a second run changes nothing', async () => {
    const event = await newEvent('live');
    const called = await saved(event.id, 1, 'called');
    const second = await saved(event.id, 2, 'waiting', 2);
    const third = await saved(event.id, 3);
    const live = new Redis(REDIS_URL);
    const messages: string[] = [];
    await live.subscribe(queueKeys.live(event.id));
    live.on('message', (channel: string) => messages.push(channel));

    await job.run();

    const snapshot = async () => ({
      queue: await redis.zrange(queueKeys.queue(event.id), 0, -1, 'WITHSCORES'),
      party: await redis.hgetall(queueKeys.party(event.id)),
      active: await redis.hgetall(queueKeys.userBooking(event.id)),
      called: await redis.hgetall(queueKeys.called(event.id)),
      stats: await redis.hgetall(queueKeys.stats(event.id)),
      seq: await redis.get(queueKeys.seq(event.id)),
    });
    const after = await snapshot();
    expect(after.queue).toEqual([second.userId, '2', third.userId, '3']);
    expect(after.party).toEqual({ [second.userId]: '2', [third.userId]: '1' });
    expect(after.active).toEqual({ [called.userId]: called.id, [second.userId]: second.id, [third.userId]: third.id });
    expect(after.called).toMatchObject({ bookingId: called.id, userId: called.userId, partySize: '1' });
    expect(after.stats).toMatchObject({ status: 'live', avg_min: '3' });
    expect(after.seq).toBe('3');
    expect(await redis.hgetall(queueKeys.booking(second.id))).toMatchObject({ eventId: event.id, seq: '2', partySize: '2', status: 'waiting' });
    await vi.waitFor(() => expect(messages).toContain(queueKeys.live(event.id)));
    await live.quit();

    await job.run();
    expect(await snapshot()).toEqual(after);
  });

  it('never puts back a booking Redis already ended: Postgres catches up instead, once the change is old enough', async () => {
    const event = await newEvent('live');
    const served = await saved(event.id, 1);
    const justLeft = await saved(event.id, 2);
    // Redis served the first one 5 minutes ago (both its status jobs were lost); the second left a moment ago.
    await redis.hset(queueKeys.booking(served.id), { eventId: event.id, userId: served.userId, status: 'served', statusAt: String(minutesAgo(5)) });
    await redis.hset(queueKeys.booking(justLeft.id), { eventId: event.id, userId: justLeft.userId, status: 'left', statusAt: String(Date.now()) });

    await job.run();

    expect(await row(served.id)).toMatchObject({ status: 'served', calledAt: expect.any(Date), servedAt: expect.any(Date) });
    expect((await row(justLeft.id))?.status).toBe('waiting'); // its job may still be on the way
    expect(await redis.zcard(queueKeys.queue(event.id))).toBe(0);
  });

  it('saves a join whose persist job was lost, but not one whose job may still be on its way', async () => {
    const event = await newEvent('open');
    const [lostUser, freshUser] = [await newUser(), await newUser()];
    const [lost, fresh] = [randomUUID(), randomUUID()];
    await redis.hset(queueKeys.userBooking(event.id), { [lostUser]: lost, [freshUser]: fresh });
    const record = (userId: string, seq: number, joinedAt: number) => ({
      eventId: event.id,
      userId,
      partySize: '2',
      seq: String(seq),
      joinedAt: new Date(joinedAt).toISOString(),
      aheadAtJoin: '0',
      status: 'waiting',
    });
    await redis.hset(queueKeys.booking(lost), record(lostUser, 1, minutesAgo(5)));
    await redis.hset(queueKeys.booking(fresh), record(freshUser, 2, Date.now() - RECONCILE_RULES.graceMs / 4));

    await job.run();

    expect(await row(lost)).toMatchObject({ eventId: event.id, userId: lostUser, partySize: 2, seq: 1, status: 'waiting' });
    expect(await row(fresh)).toBeUndefined();
  });

  it('ends bookings still active in a closed event as left, and keeps finished ones', async () => {
    const event = await newEvent('closed');
    const [waiting, served] = [await saved(event.id, 1), await saved(event.id, 2, 'served')];

    await job.run();

    expect([(await row(waiting.id))?.status, (await row(served.id))?.status]).toEqual(['left', 'served']);
  });

  it('rebuilds the people-ahead counts after Redis lost a line, counting people who already left', async () => {
    const event = await newEvent('live');
    await saved(event.id, 1, 'served', 2);
    await saved(event.id, 2, 'called', 1);
    const first = await saved(event.id, 3, 'waiting', 1);
    const left = await saved(event.id, 4, 'left', 3);
    const second = await saved(event.id, 5, 'waiting', 2);

    await job.run();

    // Served and called (before the first one waiting) are gone from the front; the one who left after it is in `gone`.
    expect(await redis.hgetall(queueKeys.stats(event.id))).toMatchObject({ joined: '9', front: '3', counted: '1' });
    expect(await redis.zrange(queueKeys.gone(event.id), 0, -1, 'WITHSCORES')).toEqual([`3:${left.id}`, '4']);
    // Everyone who joined before each: 2 + 1 = 3, and 2 + 1 + 1 + 3 = 7.
    expect(await redis.hget(queueKeys.booking(first.id), 'peopleBefore')).toBe('3');
    expect(await redis.hget(queueKeys.booking(second.id), 'peopleBefore')).toBe('7');
    // So people ahead (serving 1 + peopleBefore − front − gone before them) is 1 for the first and 1 + 1 = 2 for the second.
  });

  it('rebuilds the counts once for a line that never had them, and leaves them to the queue scripts after that', async () => {
    const event = await newEvent('live');
    const first = await saved(event.id, 1, 'waiting', 2);
    const second = await saved(event.id, 2, 'waiting', 1);
    // A line from before the counts existed: in Redis, without `joined`, `front` or `peopleBefore`.
    for (const booking of [first, second]) {
      await redis.zadd(queueKeys.queue(event.id), booking.seq, booking.userId);
      await redis.hset(queueKeys.party(event.id), booking.userId, String(booking.partySize));
      await redis.hset(queueKeys.userBooking(event.id), booking.userId, booking.id);
      await redis.hset(queueKeys.booking(booking.id), { eventId: event.id, userId: booking.userId, seq: String(booking.seq), status: 'waiting' });
    }
    await redis.hset(queueKeys.stats(event.id), 'status', 'live');

    await job.run();
    expect(await redis.hgetall(queueKeys.stats(event.id))).toMatchObject({ joined: '3', front: '0', counted: '1' });
    expect(await redis.hget(queueKeys.booking(second.id), 'peopleBefore')).toBe('2');

    await redis.hset(queueKeys.stats(event.id), 'joined', '99'); // as if the scripts had moved on
    await job.run();
    expect(await redis.hget(queueKeys.stats(event.id), 'joined')).toBe('99');
  });

  it('does nothing while another run holds the lock', async () => {
    const event = await newEvent('live');
    await saved(event.id, 1);
    await redis.set(RECONCILE_RULES.lockKey, 'another run', 'EX', 60);

    expect(await job.run()).toMatchObject({ skipped: true });
    expect(await redis.zcard(queueKeys.queue(event.id))).toBe(0);
    await redis.del(RECONCILE_RULES.lockKey);
  });
});
