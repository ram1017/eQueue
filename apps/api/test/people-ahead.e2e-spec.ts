import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { queueKeys } from '../src/queue/queue-keys.js';
import { QueueService } from '../src/queue/queue.service.js';
import type { RedisService } from '../src/redis/redis.service.js';

// The running counts behind "people ahead" (`joined`, `front`, `gone:{eventId}`, each booking's `peopleBefore`) against
// the slow, obviously right answer: add up the party sizes in line before the person, plus the party being served.
// Real Redis (infra/docker-compose.yml), its own database 12, emptied before and after. No HTTP: the queue scripts only.

const REDIS_URL = process.env.TEST_COUNTS_REDIS_URL ?? 'redis://localhost:6379/12';

describe('people ahead from running counts (e2e, real Redis)', () => {
  let client: Redis;
  let queue: QueueService;

  beforeAll(async () => {
    client = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 });
    await client.flushdb();
    queue = new QueueService({ client } as RedisService);
  });

  afterAll(async () => {
    await client.flushdb();
    await client.quit();
  });

  /** One event's line, driven through the real scripts, with a name per person to keep the tests readable. */
  async function newEvent(status: 'open' | 'live' = 'live') {
    const eventId = randomUUID();
    await queue.setStatus(eventId, status, 2);
    const bookingOf = new Map<string, string>();

    async function join(name: string, partySize: number) {
      const bookingId = randomUUID();
      const outcome = await queue.join({ eventId, userId: name, bookingId, partySize, maxPartySize: 10 });
      if (!outcome.ok) throw new Error(`join ${name}: ${outcome.code}`);
      await queue.saveLiveBooking(bookingId, {
        eventId,
        userId: name,
        partySize,
        seq: outcome.seq,
        joinedAt: new Date().toISOString(),
        aheadAtJoin: outcome.ahead,
        peopleBefore: outcome.peopleBefore,
        status: 'waiting',
      });
      bookingOf.set(name, bookingId);
      return bookingId;
    }

    /** People ahead of each named person, from the counts. `null` when they are not waiting. */
    async function counted(names: string[]) {
      const state = await queue.positions(eventId, names.map((name) => ({ userId: name, bookingId: bookingOf.get(name)! })));
      return names.map((name) => state.places.get(bookingOf.get(name)!)?.peopleAhead ?? null);
    }

    /** The same, the slow way: the whole line and every size. */
    async function bruteForce() {
      const line = await client.zrange(queueKeys.queue(eventId), 0, -1);
      const sizes = line.length ? (await client.hmget(queueKeys.party(eventId), ...line)).map(Number) : [];
      const serving = Number((await client.hget(queueKeys.called(eventId), 'partySize')) ?? 0);
      let sum = serving;
      return line.map((name, i) => {
        const ahead = sum;
        sum += sizes[i]!;
        return { name, ahead };
      });
    }

    return {
      eventId,
      join,
      counted,
      bruteForce,
      next: () => queue.next(eventId, Date.now()),
      noShow: () => queue.noShow(eventId),
      leave: (name: string) => queue.leave(eventId, name, bookingOf.get(name)!),
      remove: (name: string) => queue.remove(eventId, name, bookingOf.get(name)!),
      close: () => queue.close(eventId),
      forget: (name: string) => bookingOf.delete(name),
    };
  }

  it('follows the worked example: join, join, Next, a leave from the middle, Next, a join, a no-show', async () => {
    const line = await newEvent();
    await line.join('A', 2);
    await line.join('B', 1);
    await line.join('C', 3);

    await line.join('D', 2);
    expect(await line.counted(['D'])).toEqual([6]); // A + B + C
    await line.join('E', 1);
    expect(await line.counted(['D', 'E'])).toEqual([6, 8]);

    await line.next(); // A is called
    expect(await line.counted(['D', 'E'])).toEqual([6, 8]); // serving 2 + B + C; and + D

    expect(await line.leave('C')).toBe('OK'); // from the middle
    expect(await line.counted(['D', 'E'])).toEqual([3, 5]);
    expect(await client.zcard(`gone:{${line.eventId}}`)).toBe(1);

    await line.next(); // A done, B called; the front passes C, so C leaves the gone list
    expect(await line.counted(['D', 'E'])).toEqual([1, 3]);
    expect(await client.zcard(`gone:{${line.eventId}}`)).toBe(0);

    await line.join('G', 4);
    expect(await line.counted(['G'])).toEqual([4]); // serving B 1 + D 2 + E 1

    await line.noShow(); // B did not come
    expect(await line.counted(['D', 'E', 'G'])).toEqual([0, 2, 3]);
  });

  it('matches the full sum after every step of a long random mix of joins, Nexts, leaves, removals and no-shows', async () => {
    const line = await newEvent();
    // A fixed seed, so a failure can be replayed.
    let seed = 20261229;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    let people = 0;
    const waiting = async () => (await line.bruteForce()).map((entry) => entry.name);

    for (let step = 0; step < 400; step++) {
      const roll = random();
      const inLine = await waiting();
      if (roll < 0.45 || inLine.length < 3) {
        await line.join(`p${++people}`, 1 + Math.floor(random() * 4));
      } else if (roll < 0.65) {
        await line.next();
      } else if (roll < 0.8) {
        expect(await line.leave(inLine[Math.floor(random() * inLine.length)]!)).toBe('OK');
      } else if (roll < 0.9) {
        expect(await line.remove(inLine[Math.floor(random() * inLine.length)]!)).toBe('OK');
      } else {
        await line.noShow();
      }
      const expected = await line.bruteForce();
      expect(await line.counted(expected.map((entry) => entry.name))).toEqual(expected.map((entry) => entry.ahead));
    }
  });

  it('stays exact when joins, leaves and Nexts run at the same moment', async () => {
    const line = await newEvent();
    for (let i = 1; i <= 20; i++) await line.join(`early${i}`, 1 + (i % 4));
    await Promise.all([
      ...Array.from({ length: 30 }, (_, i) => line.join(`late${i}`, 1 + (i % 3))),
      ...[3, 7, 11, 15].map((i) => line.leave(`early${i}`)),
      line.next(),
      line.next(),
      line.next(),
    ]);
    const expected = await line.bruteForce();
    expect(expected.length).toBeGreaterThan(40);
    expect(await line.counted(expected.map((entry) => entry.name))).toEqual(expected.map((entry) => entry.ahead));
  });

  it('counts a party that rejoined from its new booking only, and empties the gone list on close', async () => {
    const line = await newEvent();
    await line.join('A', 2);
    await line.join('B', 3);
    await line.join('C', 1);
    await line.leave('B');
    line.forget('B');
    await line.join('B', 3); // back in at the end
    expect(await line.counted(['C', 'B'])).toEqual([2, 3]);

    await line.close();
    expect(await client.exists(`gone:{${line.eventId}}`)).toBe(0);
  });

  it('learns the pace per booking: the size of the group served does not matter', async () => {
    const { eventId } = await newEvent(); // the host's figure: 2 minutes
    await queue.recordServe(eventId, 4);
    expect((await queue.queueSizes([eventId]))[0]!.minPerPerson).toBeCloseTo(2.6); // 0.3 × 4 + 0.7 × 2
  });
});
