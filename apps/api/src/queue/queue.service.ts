import { Inject, Injectable } from '@nestjs/common';
import { type BookingLifecycleStatus, type EventLifecycleStatus, isActiveBooking, nextPace } from '@equeue/domain';
import { RedisService } from '../redis/redis.service.js';
import { FINISHED_BOOKING_TTL_SECONDS, queueKeys, RAISE_SEQ_SCRIPT } from './queue-keys.js';

/**
 * Joins the line in ONE atomic step, so two people joining at the same moment can never both win the same place or
 * book twice. Statuses that accept joins: open, live, paused (`acceptsJoins` in @equeue/domain).
 * KEYS: stats, ub, queue, seq, party. ARGV: userId, bookingId, partySize, maxPartySize.
 * Answers { 'OK', seq, rank } or { error code, bookingId when already in the queue }.
 */
const JOIN_SCRIPT = `
local status = redis.call('HGET', KEYS[1], 'status')
if status ~= 'open' and status ~= 'live' and status ~= 'paused' then return { 'EVENT_NOT_OPEN' } end
local existing = redis.call('HGET', KEYS[2], ARGV[1])
if existing then return { 'ALREADY_IN_QUEUE', existing } end
if tonumber(ARGV[3]) > tonumber(ARGV[4]) then return { 'PARTY_TOO_LARGE' } end
local seq = redis.call('INCR', KEYS[4])
redis.call('ZADD', KEYS[3], 'NX', seq, ARGV[1])
redis.call('HSET', KEYS[5], ARGV[1], ARGV[3])
redis.call('HSET', KEYS[2], ARGV[1], ARGV[2])
return { 'OK', seq, redis.call('ZRANK', KEYS[3], ARGV[1]) }
`;

/**
 * The host's "Next", in ONE atomic step: the party being served is done (it leaves `called` and `ub`, so the person
 * may join again), and the first in line is called. Only while live (`acceptsServing` in @equeue/domain).
 * KEYS: stats, queue, party, ub, called. ARGV: now (epoch ms).
 * Answers { 'OK', served bookingId, served partySize, previous Next time, called bookingId } ('' when none),
 * or { 'INVALID_TRANSITION' } / { 'QUEUE_EMPTY' }.
 */
const NEXT_SCRIPT = `
if redis.call('HGET', KEYS[1], 'status') ~= 'live' then return { 'INVALID_TRANSITION' } end
local served = redis.call('HMGET', KEYS[5], 'bookingId', 'userId', 'partySize')
local head = redis.call('ZPOPMIN', KEYS[2])
if not served[1] and #head == 0 then return { 'QUEUE_EMPTY' } end
local previous = redis.call('HGET', KEYS[1], 'last_at') or ''
if served[2] then
  redis.call('HDEL', KEYS[4], served[2])
  redis.call('HINCRBY', KEYS[1], 'served', 1)
end
redis.call('DEL', KEYS[5])
local calledId = ''
if #head > 0 then
  local userId = head[1]
  calledId = redis.call('HGET', KEYS[4], userId) or ''
  local size = redis.call('HGET', KEYS[3], userId) or '1'
  redis.call('HDEL', KEYS[3], userId)
  redis.call('HSET', KEYS[5], 'bookingId', calledId, 'userId', userId, 'partySize', size, 'calledAt', ARGV[1])
end
redis.call('HSET', KEYS[1], 'last_at', ARGV[1])
return { 'OK', served[1] or '', served[3] or '', previous, calledId }
`;

/**
 * The host's "No-show": the party called did not come. Ends it like a serve (it may join again) but counts a no-show
 * and takes no pace sample. Only while live. KEYS: stats, ub, called.
 * Answers { 'OK', bookingId } or { 'INVALID_TRANSITION' } / { 'NOBODY_CALLED' }.
 */
const NO_SHOW_SCRIPT = `
if redis.call('HGET', KEYS[1], 'status') ~= 'live' then return { 'INVALID_TRANSITION' } end
local called = redis.call('HMGET', KEYS[3], 'bookingId', 'userId')
if not called[1] then return { 'NOBODY_CALLED' } end
redis.call('HDEL', KEYS[2], called[2])
redis.call('DEL', KEYS[3])
redis.call('HINCRBY', KEYS[1], 'no_shows', 1)
return { 'OK', called[1] }
`;

/**
 * The host takes one waiting party out of the line (counted as a no-show). Only that exact booking: the person may
 * have left and joined again meanwhile. While open, live or paused. KEYS: stats, queue, party, ub. ARGV: userId,
 * bookingId. Answers { 'OK' } or { 'INVALID_TRANSITION' } / { 'NOT_IN_QUEUE' }.
 */
const REMOVE_SCRIPT = `
local status = redis.call('HGET', KEYS[1], 'status')
if status ~= 'open' and status ~= 'live' and status ~= 'paused' then return { 'INVALID_TRANSITION' } end
if redis.call('HGET', KEYS[4], ARGV[1]) ~= ARGV[2] then return { 'NOT_IN_QUEUE' } end
if redis.call('ZREM', KEYS[2], ARGV[1]) == 0 then return { 'NOT_IN_QUEUE' } end
redis.call('HDEL', KEYS[3], ARGV[1])
redis.call('HDEL', KEYS[4], ARGV[1])
redis.call('HINCRBY', KEYS[1], 'no_shows', 1)
return { 'OK' }
`;

/**
 * The visitor leaves (F6), whatever the event's status: only that exact active booking. A waiting party leaves the line
 * (everyone behind moves up); a called one frees the "now serving" slot, and the host presses Next. Counts nothing.
 * KEYS: queue, party, ub, called. ARGV: userId, bookingId. Answers { 'OK' } or { 'BOOKING_NOT_ACTIVE' }.
 */
const LEAVE_SCRIPT = `
if redis.call('HGET', KEYS[3], ARGV[1]) ~= ARGV[2] then return { 'BOOKING_NOT_ACTIVE' } end
if redis.call('ZREM', KEYS[1], ARGV[1]) == 1 then
  redis.call('HDEL', KEYS[2], ARGV[1])
elseif redis.call('HGET', KEYS[4], 'bookingId') == ARGV[2] then
  redis.call('DEL', KEYS[4])
end
redis.call('HDEL', KEYS[3], ARGV[1])
return { 'OK' }
`;

/**
 * Closing: the status becomes closed (joins stop at once) and the line is emptied, in one step. Answers the ids of
 * every booking that was still active (waiting or called): they end as `left`. KEYS: stats, queue, party, ub, called.
 */
const CLOSE_SCRIPT = `
redis.call('HSET', KEYS[1], 'status', 'closed')
local ids = redis.call('HVALS', KEYS[4])
redis.call('DEL', KEYS[2], KEYS[3], KEYS[4], KEYS[5])
return ids
`;

export type JoinOutcome =
  | { ok: true; seq: number; ahead: number }
  | { ok: false; code: 'EVENT_NOT_OPEN' | 'PARTY_TOO_LARGE' }
  | { ok: false; code: 'ALREADY_IN_QUEUE'; bookingId: string };

export type NextOutcome =
  | {
      ok: true;
      served: { bookingId: string; partySize: number } | null;
      /** When the previous Next was pressed (epoch ms): the served party was called then. */
      previousNextAt: number | null;
      calledBookingId: string | null;
    }
  | { ok: false; code: 'INVALID_TRANSITION' | 'QUEUE_EMPTY' };

/** What Redis keeps about a booking (`booking:{id}`), so it can be read before the worker saves the row. */
export interface LiveBooking {
  eventId: string;
  userId: string;
  partySize: number;
  seq: number;
  joinedAt: string;
  aheadAtJoin: number;
  status: BookingLifecycleStatus;
}

/** The party the host called and is serving now. */
export interface ServingParty {
  bookingId: string;
  userId: string;
  partySize: number;
  calledAt: string;
}

/** One waiting party, in order. */
export interface WaitingParty {
  userId: string;
  bookingId: string;
  partySize: number;
}

/** How long one event's line is, and how serving has gone. */
export interface QueueSize {
  /** Counters for the host: parties served, and no-shows (removed parties included). */
  served: number;
  noShows: number;
  inQueue: number;
  /** Learned minutes per person; `null` before the first serve when the host gave no figure. */
  minPerPerson: number | null;
  /** The status in Redis: it changes there and in Postgres together, but cached copies of the event can lag. */
  status: EventLifecycleStatus | null;
}

/** Everything needed to compute positions and waits in one event. */
export interface LiveState {
  eventStatus: EventLifecycleStatus | null;
  /** Minutes per person: learned from serves, or the host's own figure until then. */
  minPerPerson: number | null;
  serving: ServingParty | null;
  /** The waiting line in order: all of it, or up to and including one person (see `liveState`). */
  waiting: WaitingParty[];
}

/** The live queue in Redis. Postgres is the record; position is always the Redis rank and is never stored. */
@Injectable()
export class QueueService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * Puts the event's status (and the host's minutes per person, as the first pace) in `stats:{eventId}` if Redis does
   * not have them yet: a new event, or Redis lost its data. Never overwrites: status changes write it themselves.
   * Answers `true` when the status was missing, so a caller about to join can first raise the counter (`raiseSeq`).
   */
  async ensureStatus(eventId: string, status: EventLifecycleStatus, minPerPerson: number | null): Promise<boolean> {
    const pipeline = this.redis.client.pipeline().hsetnx(queueKeys.stats(eventId), 'status', status);
    if (minPerPerson !== null) pipeline.hsetnx(queueKeys.stats(eventId), 'avg_min', String(minPerPerson));
    const results = await pipeline.exec();
    return results?.[0]?.[1] === 1;
  }

  /**
   * Never lets the place counter `seq:{eventId}` fall below `floor`, the highest seq Postgres has saved. After Redis
   * lost an event the counter would start again at 1 and new joins would go ahead of people already in line.
   */
  async raiseSeq(eventId: string, floor: number): Promise<void> {
    if (floor > 0) await this.redis.client.eval(RAISE_SEQ_SCRIPT, 1, queueKeys.seq(eventId), String(floor));
  }

  /** A status change the host made (Postgres already has it). */
  async setStatus(eventId: string, status: EventLifecycleStatus, minPerPerson: number | null): Promise<void> {
    const pipeline = this.redis.client.pipeline().hset(queueKeys.stats(eventId), 'status', status);
    if (minPerPerson !== null) pipeline.hsetnx(queueKeys.stats(eventId), 'avg_min', String(minPerPerson));
    await pipeline.exec();
  }

  async join(args: { eventId: string; userId: string; bookingId: string; partySize: number; maxPartySize: number }): Promise<JoinOutcome> {
    const { eventId } = args;
    const reply = (await this.redis.client.eval(
      JOIN_SCRIPT,
      5,
      queueKeys.stats(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.queue(eventId),
      queueKeys.seq(eventId),
      queueKeys.party(eventId),
      args.userId,
      args.bookingId,
      args.partySize,
      args.maxPartySize,
    )) as [string, ...(string | number)[]];
    const [code, first, second] = reply;
    if (code === 'OK') return { ok: true, seq: Number(first), ahead: Number(second) };
    if (code === 'ALREADY_IN_QUEUE') return { ok: false, code, bookingId: String(first) };
    if (code === 'EVENT_NOT_OPEN' || code === 'PARTY_TOO_LARGE') return { ok: false, code };
    throw new Error(`Unexpected join reply: ${code}`);
  }

  /** The host's Next. See NEXT_SCRIPT. */
  async next(eventId: string, nowMs: number): Promise<NextOutcome> {
    const reply = (await this.redis.client.eval(
      NEXT_SCRIPT,
      5,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
      nowMs,
    )) as string[];
    const [code, servedId, servedSize, previous, calledId] = reply;
    if (code === 'INVALID_TRANSITION' || code === 'QUEUE_EMPTY') return { ok: false, code };
    if (code !== 'OK') throw new Error(`Unexpected next reply: ${code}`);
    return {
      ok: true,
      served: servedId ? { bookingId: servedId, partySize: Number(servedSize) || 1 } : null,
      previousNextAt: previous ? Number(previous) : null,
      calledBookingId: calledId || null,
    };
  }

  /** The host's No-show. See NO_SHOW_SCRIPT. */
  async noShow(eventId: string): Promise<{ ok: true; bookingId: string } | { ok: false; code: 'INVALID_TRANSITION' | 'NOBODY_CALLED' }> {
    const [code, bookingId] = (await this.redis.client.eval(
      NO_SHOW_SCRIPT,
      3,
      queueKeys.stats(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
    )) as string[];
    if (code === 'OK' && bookingId) return { ok: true, bookingId };
    if (code === 'INVALID_TRANSITION' || code === 'NOBODY_CALLED') return { ok: false, code };
    throw new Error(`Unexpected no-show reply: ${code}`);
  }

  /** Takes one waiting booking out of the line. See REMOVE_SCRIPT. */
  async remove(eventId: string, userId: string, bookingId: string): Promise<'OK' | 'INVALID_TRANSITION' | 'NOT_IN_QUEUE'> {
    const [code] = (await this.redis.client.eval(
      REMOVE_SCRIPT,
      4,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      userId,
      bookingId,
    )) as string[];
    if (code === 'OK' || code === 'INVALID_TRANSITION' || code === 'NOT_IN_QUEUE') return code;
    throw new Error(`Unexpected remove reply: ${code}`);
  }

  /** The visitor gives their place up. See LEAVE_SCRIPT. */
  async leave(eventId: string, userId: string, bookingId: string): Promise<'OK' | 'BOOKING_NOT_ACTIVE'> {
    const [code] = (await this.redis.client.eval(
      LEAVE_SCRIPT,
      4,
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
      userId,
      bookingId,
    )) as string[];
    if (code === 'OK' || code === 'BOOKING_NOT_ACTIVE') return code;
    throw new Error(`Unexpected leave reply: ${code}`);
  }

  /** Closes the event in Redis and empties its line. Answers the bookings that were still active. See CLOSE_SCRIPT. */
  async close(eventId: string): Promise<string[]> {
    return (await this.redis.client.eval(
      CLOSE_SCRIPT,
      5,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
    )) as string[];
  }

  /**
   * Learns from one serve: it took `minutes` for a party of `partySize` (domain `nextPace`). Read and write are two
   * steps: two hosts pressing Next in the same millisecond can lose one sample, which only nudges an estimate.
   */
  async recordServe(eventId: string, minutes: number, partySize: number): Promise<void> {
    const current = await this.redis.client.hget(queueKeys.stats(eventId), 'avg_min');
    const pace = nextPace(current === null ? null : Number(current), minutes / Math.max(partySize, 1));
    await this.redis.client
      .pipeline()
      .hset(queueKeys.stats(eventId), 'avg_min', String(pace))
      .hincrby(queueKeys.stats(eventId), 'samples', 1)
      .exec();
  }

  /** Tells every API instance (and through them every open tracker) that this event's line changed. */
  async publish(eventId: string): Promise<void> {
    await this.redis.client.publish(queueKeys.live(eventId), 'changed');
  }

  /** Written right after a successful join. Not part of the script: its key has no event hash tag. */
  async saveLiveBooking(bookingId: string, booking: LiveBooking): Promise<void> {
    await this.redis.client.hset(queueKeys.booking(bookingId), {
      ...booking,
      partySize: String(booking.partySize),
      seq: String(booking.seq),
      aheadAtJoin: String(booking.aheadAtJoin),
    });
  }

  /**
   * Bookings' new status in their Redis records, with when it changed (`statusAt`, epoch ms: the reconcile job uses it
   * to tell a lost status job from one still on its way). Finished ones expire after a day (Postgres has them by then).
   */
  async markBookings(bookingIds: string[], status: BookingLifecycleStatus): Promise<void> {
    if (!bookingIds.length) return;
    const pipeline = this.redis.client.pipeline();
    const statusAt = String(Date.now());
    for (const id of bookingIds) {
      pipeline.hset(queueKeys.booking(id), 'status', status, 'statusAt', statusAt);
      if (!isActiveBooking(status)) pipeline.expire(queueKeys.booking(id), FINISHED_BOOKING_TTL_SECONDS);
    }
    await pipeline.exec();
  }

  async liveBooking(bookingId: string): Promise<LiveBooking | null> {
    const hash = await this.redis.client.hgetall(queueKeys.booking(bookingId));
    if (!hash.eventId || !hash.userId) return null;
    return {
      eventId: hash.eventId,
      userId: hash.userId,
      partySize: Number(hash.partySize),
      seq: Number(hash.seq),
      joinedAt: hash.joinedAt ?? '',
      aheadAtJoin: Number(hash.aheadAtJoin),
      status: (hash.status as BookingLifecycleStatus | undefined) ?? 'waiting',
    };
  }

  /** Several bookings' statuses at once (`null` when Redis has no record). */
  async liveStatuses(bookingIds: string[]): Promise<(BookingLifecycleStatus | null)[]> {
    if (!bookingIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of bookingIds) pipeline.hget(queueKeys.booking(id), 'status');
    const replies = (await pipeline.exec()) ?? [];
    return bookingIds.map((_, i) => (replies[i]?.[1] as BookingLifecycleStatus | null | undefined) ?? null);
  }

  /**
   * The event's line, for positions and waits: up to and including one person (none of it when they are not waiting;
   * what one tracker needs), the first `first` parties (the host's list), or all of it (every tracker of the event).
   */
  async liveState(eventId: string, upto: { userId: string } | { first: number } | 'all'): Promise<LiveState> {
    const client = this.redis.client;
    const [[status, avgMin], serving, last] = await Promise.all([
      client.hmget(queueKeys.stats(eventId), 'status', 'avg_min'),
      client.hgetall(queueKeys.called(eventId)),
      upto === 'all'
        ? Promise.resolve(-1)
        : 'userId' in upto
          ? client.zrank(queueKeys.queue(eventId), upto.userId)
          : Promise.resolve(upto.first - 1),
    ]);
    // ZRANGE 0 -1 is the whole line; any other end below 0 (a rank of null, or `first: 0`) means none of it.
    const none = last === null || (last < 0 && upto !== 'all');
    const userIds = none ? [] : await client.zrange(queueKeys.queue(eventId), 0, last);
    const [sizes, bookingIds] = userIds.length
      ? await Promise.all([
          client.hmget(queueKeys.party(eventId), ...userIds),
          client.hmget(queueKeys.userBooking(eventId), ...userIds),
        ])
      : [[], []];
    return {
      eventStatus: (status as EventLifecycleStatus | null) ?? null,
      minPerPerson: avgMin === null || avgMin === undefined ? null : Number(avgMin),
      serving:
        serving.bookingId && serving.userId
          ? {
              bookingId: serving.bookingId,
              userId: serving.userId,
              partySize: Number(serving.partySize) || 1,
              calledAt: new Date(Number(serving.calledAt)).toISOString(),
            }
          : null,
      waiting: userIds.map((userId, i) => ({ userId, bookingId: bookingIds[i] ?? '', partySize: Number(sizes[i]) || 1 })),
    };
  }

  /** Parties waiting and the learned pace of each event, in one round trip. */
  async queueSizes(eventIds: string[]): Promise<QueueSize[]> {
    if (!eventIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of eventIds) {
      pipeline.zcard(queueKeys.queue(id)).hmget(queueKeys.stats(id), 'status', 'avg_min', 'served', 'no_shows');
    }
    const replies = (await pipeline.exec()) ?? [];
    return eventIds.map((_, i) => {
      const [status, pace, served, noShows] = (replies[2 * i + 1]?.[1] as (string | null)[] | undefined) ?? [];
      return {
        inQueue: Number(replies[2 * i]?.[1] ?? 0),
        served: Number(served ?? 0),
        noShows: Number(noShows ?? 0),
        minPerPerson: typeof pace === 'string' ? Number(pace) : null,
        status: (status as EventLifecycleStatus | null | undefined) ?? null,
      };
    });
  }

  /** The person's active booking in this event, if any. */
  async activeBookingId(eventId: string, userId: string): Promise<string | null> {
    return this.redis.client.hget(queueKeys.userBooking(eventId), userId);
  }

  /** The person's active booking in each event (null where none), in one round trip. */
  async activeBookingIds(eventIds: string[], userId: string): Promise<(string | null)[]> {
    if (!eventIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of eventIds) pipeline.hget(queueKeys.userBooking(id), userId);
    const replies = (await pipeline.exec()) ?? [];
    return replies.map(([error, value]) => {
      if (error) throw error;
      return typeof value === 'string' ? value : null;
    });
  }

  /** When each waiting booking joined (for the host's list), in one round trip. */
  async joinedAt(bookingIds: string[]): Promise<string[]> {
    if (!bookingIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of bookingIds) pipeline.hget(queueKeys.booking(id), 'joinedAt');
    const replies = (await pipeline.exec()) ?? [];
    return bookingIds.map((_, i) => {
      const value = replies[i]?.[1];
      return typeof value === 'string' ? value : '';
    });
  }
}
