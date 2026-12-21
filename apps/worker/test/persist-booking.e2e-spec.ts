import { randomUUID } from 'node:crypto';
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import type { PersistBookingJob } from '@equeue/contracts';
import { bookings, createDb, type DbHandle, eq, eventNotify, events, inArray, users } from '@equeue/db';
import { generateEventCode } from '@equeue/domain';
import { loadWorkerEnv } from '../src/config.js';
import { PersistBookingHandler, type QueueRecord } from '../src/handlers/persist-booking.js';
import { pollOnce } from '../src/sqs/poller.js';

// Real Postgres and ElasticMQ (infra/docker-compose.yml, migrations applied). Rows made here are deleted afterwards.
describe('persist-booking (e2e)', () => {
  let db: DbHandle;
  let handler: PersistBookingHandler;
  let eventId: string;
  const userIds: string[] = [];

  async function newUser(): Promise<string> {
    const [user] = await db.db
      .insert(users)
      .values({ email: `worker-${randomUUID()}@example.com`, verifiedAt: new Date() })
      .returning();
    userIds.push(user!.id);
    return user!.id;
  }

  const jobFor = (userId: string, seq: number): PersistBookingJob => ({
    bookingId: randomUUID(),
    eventId,
    userId,
    partySize: 1,
    seq,
    joinedAt: new Date().toISOString(),
  });
  const record = (job: unknown): QueueRecord => ({ id: randomUUID(), body: JSON.stringify(job) });
  const rowsFor = (ids: string[]) => db.db.select().from(bookings).where(inArray(bookings.id, ids));

  beforeAll(async () => {
    db = createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: 2 });
    handler = new PersistBookingHandler(db);
    const hostId = await newUser();
    const [event] = await db.db
      .insert(events)
      .values({
        hostId,
        code: generateEventCode(),
        name: 'Worker test',
        place: 'Hall',
        startsAt: new Date(Date.now() + 60 * 60 * 1000),
        status: 'open',
        maxPartySize: 4,
      })
      .returning();
    eventId = event!.id;
  });

  afterAll(async () => {
    await db.db.delete(bookings).where(eq(bookings.eventId, eventId));
    await db.db.delete(eventNotify).where(eq(eventNotify.eventId, eventId));
    await db.db.delete(events).where(eq(events.id, eventId));
    await db.db.delete(users).where(inArray(users.id, userIds));
    await db.close();
  });

  it('saves a batch, and a repeated delivery changes nothing', async () => {
    const jobs = [jobFor(await newUser(), 1), jobFor(await newUser(), 2)];
    expect(await handler.handle(jobs.map(record))).toEqual({ failedIds: [] });
    expect(await handler.handle(jobs.map(record))).toEqual({ failedIds: [] });
    const rows = await rowsFor(jobs.map((job) => job.bookingId));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === jobs[0]!.bookingId)).toMatchObject({ seq: 1, status: 'waiting', userId: jobs[0]!.userId });
  });

  it('removes the Notify me row of a person who joined', async () => {
    const userId = await newUser();
    await db.db.insert(eventNotify).values({ userId, eventId });
    await handler.handle([record(jobFor(userId, 3))]);
    expect(await db.db.select().from(eventNotify).where(eq(eventNotify.userId, userId))).toEqual([]);
  });

  it('does nothing with an empty batch', async () => {
    expect(await handler.handle([])).toEqual({ failedIds: [] });
  });

  it('fails only the records that cannot be saved, and saves the rest', async () => {
    const good = jobFor(await newUser(), 4);
    const unknownUser = jobFor(randomUUID(), 5); // breaks the user foreign key
    const goodRecord = record(good);
    const badRecord = record(unknownUser);
    const notAJob = { id: 'm-bad', body: '{"hello": 1}' };
    const notJson = { id: 'm-garbled', body: 'not json' };
    const result = await handler.handle([goodRecord, badRecord, notAJob, notJson]);
    expect(result.failedIds.sort()).toEqual([badRecord.id, 'm-bad', 'm-garbled'].sort());
    expect(await rowsFor([good.bookingId, unknownUser.bookingId])).toHaveLength(1);
  });

  it('retries a rejoin that arrives before the old booking ended, and saves it once it has', async () => {
    const userId = await newUser();
    const first = jobFor(userId, 6);
    await handler.handle([record(first)]);
    const rejoin = record(jobFor(userId, 7));
    expect((await handler.handle([rejoin])).failedIds).toEqual([rejoin.id]);
    await db.db.update(bookings).set({ status: 'left' }).where(eq(bookings.id, first.bookingId));
    expect((await handler.handle([rejoin])).failedIds).toEqual([]);
  });

  it('reads a queue: saves and deletes a good message, leaves a failed one for retry', async () => {
    const sqs = new SQSClient({
      region: 'ap-south-1',
      endpoint: 'http://localhost:9324',
      credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
    });
    // A queue of its own, so a worker running in dev does not take these messages.
    const { QueueUrl } = await sqs.send(
      new CreateQueueCommand({ QueueName: `persist-booking-test-${randomUUID()}`, Attributes: { VisibilityTimeout: '30' } }),
    );
    try {
      const job = jobFor(await newUser(), 8);
      await sqs.send(new SendMessageCommand({ QueueUrl, MessageBody: JSON.stringify(job) }));
      await sqs.send(new SendMessageCommand({ QueueUrl, MessageBody: 'not json' }));
      let received = 0;
      for (let tries = 0; received < 2 && tries < 5; tries++) {
        received += await pollOnce(sqs, QueueUrl!, (records) => handler.handle(records), 1);
      }
      expect(received).toBe(2);
      expect(await rowsFor([job.bookingId])).toHaveLength(1);
      const { Attributes } = await sqs.send(
        new GetQueueAttributesCommand({
          QueueUrl,
          AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'],
        }),
      );
      // The good message is gone; the bad one waits out its visibility timeout to be tried again.
      expect(Attributes).toMatchObject({ ApproximateNumberOfMessages: '0', ApproximateNumberOfMessagesNotVisible: '1' });
    } finally {
      await sqs.send(new DeleteQueueCommand({ QueueUrl }));
      sqs.destroy();
    }
  });
});
