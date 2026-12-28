import { randomUUID } from 'node:crypto';
import type { EventClosedJob, NotifyQueueOpenJob, PersistBookingJob } from '@equeue/contracts';
import { bookings, createDb, type DbHandle, eq, eventNotify, events, inArray, users } from '@equeue/db';
import { type EventLifecycleStatus, generateEventCode } from '@equeue/domain';
import { loadWorkerEnv } from '../src/config.js';
import { type AlertEmail, AlertEmailSender } from '../src/email/alert-email.sender.js';
import type { QueueRecord } from '../src/handlers/batch.js';
import { EventClosedHandler } from '../src/handlers/event-closed.js';
import { NotifyQueueOpenHandler } from '../src/handlers/notify-queue-open.js';
import { PersistBookingHandler } from '../src/handlers/persist-booking.js';

/** Keeps the emails instead of sending them; can be told to fail once. */
class CapturingSender extends AlertEmailSender {
  readonly sent: { emails: AlertEmail[]; key: string }[] = [];
  failNext = false;
  sendBatch(emails: AlertEmail[], idempotencyKey: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error('Resend is down'));
    }
    this.sent.push({ emails, key: idempotencyKey });
    return Promise.resolve();
  }
}

// The host's jobs (F5): event-closed, notify-queue-open, and persist-booking into a closed event. Real Postgres
// (migrations applied). Rows made here are deleted afterwards.
describe('host jobs (e2e)', () => {
  let db: DbHandle;
  const userIds: string[] = [];
  const eventIds: string[] = [];
  const record = (body: unknown): QueueRecord => ({ id: randomUUID(), body: JSON.stringify(body) });

  async function newUser(contact: { email?: string; phone?: string; notifyEmail?: string } = {}): Promise<string> {
    const values = contact.email || contact.phone ? contact : { ...contact, email: `worker-${randomUUID()}@example.com` };
    const [user] = await db.db.insert(users).values({ ...values, verifiedAt: new Date() }).returning();
    userIds.push(user!.id);
    return user!.id;
  }

  async function newEvent(status: EventLifecycleStatus, name = 'Host jobs test') {
    const [event] = await db.db
      .insert(events)
      .values({
        hostId: await newUser(),
        code: generateEventCode(),
        name,
        place: 'Hall',
        startsAt: new Date(Date.now() + 60 * 60 * 1000),
        status,
        maxPartySize: 4,
      })
      .returning();
    eventIds.push(event!.id);
    return event!;
  }

  let seq = 0;
  async function booking(eventId: string, status: 'waiting' | 'called' | 'served' = 'waiting') {
    const id = randomUUID();
    await db.db.insert(bookings).values({ id, eventId, userId: await newUser(), partySize: 1, seq: ++seq, status });
    return id;
  }
  const statusOf = async (id: string) => (await db.db.select().from(bookings).where(eq(bookings.id, id)))[0]?.status;

  beforeAll(() => {
    db = createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: 2 });
  });

  afterAll(async () => {
    await db.db.delete(bookings).where(inArray(bookings.eventId, eventIds));
    await db.db.delete(eventNotify).where(inArray(eventNotify.eventId, eventIds));
    await db.db.delete(events).where(inArray(events.id, eventIds));
    await db.db.delete(users).where(inArray(users.id, userIds));
    await db.close();
  });

  describe('event-closed', () => {
    it('ends waiting and called bookings as left, keeps finished ones, drops Notify me rows; a repeat is harmless', async () => {
      const handler = new EventClosedHandler(db);
      const event = await newEvent('closed');
      const [waiting, called, served] = [await booking(event.id), await booking(event.id, 'called'), await booking(event.id, 'served')];
      await db.db.insert(eventNotify).values({ eventId: event.id, userId: await newUser() });
      const job = record({ eventId: event.id, at: new Date().toISOString() } satisfies EventClosedJob);

      expect(await handler.handle([job, job])).toEqual({ failedIds: [] });
      expect([await statusOf(waiting), await statusOf(called), await statusOf(served)]).toEqual(['left', 'left', 'served']);
      expect(await db.db.select().from(eventNotify).where(eq(eventNotify.eventId, event.id))).toEqual([]);
    });
  });

  describe('persist-booking into a closed event', () => {
    it('saves a join that arrives after the close as left', async () => {
      const event = await newEvent('closed');
      const job: PersistBookingJob = {
        bookingId: randomUUID(),
        eventId: event.id,
        userId: await newUser(),
        partySize: 1,
        seq: ++seq,
        joinedAt: new Date().toISOString(),
      };
      expect(await new PersistBookingHandler(db).handle([record(job)])).toEqual({ failedIds: [] });
      expect(await statusOf(job.bookingId)).toBe('left');
    });
  });

  describe('notify-queue-open', () => {
    const webUrl = 'https://equeue.test';

    it('emails everyone who asked, at their alert email, once, with a link to the event', async () => {
      const sender = new CapturingSender();
      const handler = new NotifyQueueOpenHandler(db, sender, webUrl);
      const event = await newEvent('open', 'Evening <Aarti>');
      const byEmail = `asha-${randomUUID()}@example.com`;
      const byAlert = `ravi-${randomUUID()}@example.com`;
      const people = [
        await newUser({ email: byEmail }),
        await newUser({ phone: `+9170${String(Date.now()).slice(-8)}`, notifyEmail: byAlert }),
        await newUser({ phone: `+9180${String(Date.now()).slice(-8)}` }), // no email: nothing to send
      ];
      await db.db.insert(eventNotify).values(people.map((userId) => ({ eventId: event.id, userId })));
      const job = record({ eventId: event.id } satisfies NotifyQueueOpenJob);

      expect(await handler.handle([job])).toEqual({ failedIds: [] });
      expect(sender.sent).toHaveLength(1);
      const emails = sender.sent[0]!.emails;
      expect(emails.map((email) => email.to).sort()).toEqual([byAlert, byEmail].sort());
      expect(emails[0]).toMatchObject({ subject: 'The queue for Evening <Aarti> is open' });
      expect(emails[0]!.text).toContain(`${webUrl}/e/${event.code}`);
      expect(emails[0]!.html).toContain('Evening &lt;Aarti&gt;');

      // A repeat sends nothing: every row is marked.
      expect(await handler.handle([job])).toEqual({ failedIds: [] });
      expect(sender.sent).toHaveLength(1);
      const rows = await db.db.select().from(eventNotify).where(eq(eventNotify.eventId, event.id));
      expect(rows.every((row) => row.notifiedAt !== null)).toBe(true);
    });

    it('retries when sending fails, and then sends with the same idempotency key', async () => {
      const sender = new CapturingSender();
      const handler = new NotifyQueueOpenHandler(db, sender, webUrl);
      const event = await newEvent('open');
      await db.db.insert(eventNotify).values({ eventId: event.id, userId: await newUser() });
      const job = record({ eventId: event.id } satisfies NotifyQueueOpenJob);

      sender.failNext = true;
      expect(await handler.handle([job])).toEqual({ failedIds: [job.id] });
      expect(await handler.handle([job])).toEqual({ failedIds: [] });
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]!.key).toMatch(new RegExp(`^queue-open/${event.id}/[0-9a-f]{32}$`));
    });

    it('sends nothing once the event has closed', async () => {
      const sender = new CapturingSender();
      const event = await newEvent('closed');
      await db.db.insert(eventNotify).values({ eventId: event.id, userId: await newUser() });
      expect(await new NotifyQueueOpenHandler(db, sender, webUrl).handle([record({ eventId: event.id })])).toEqual({ failedIds: [] });
      expect(sender.sent).toEqual([]);
    });
  });
});
