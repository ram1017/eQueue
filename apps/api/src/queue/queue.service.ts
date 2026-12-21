import { Inject, Injectable } from '@nestjs/common';
import type { EventLifecycleStatus } from '@equeue/domain';
import { RedisService } from '../redis/redis.service.js';
import { queueKeys } from './queue-keys.js';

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

export type JoinOutcome =
  | { ok: true; seq: number; ahead: number }
  | { ok: false; code: 'EVENT_NOT_OPEN' | 'PARTY_TOO_LARGE' }
  | { ok: false; code: 'ALREADY_IN_QUEUE'; bookingId: string };

/** What Redis keeps about an active booking (`booking:{id}`), so it can be read before the worker saves the row. */
export interface LiveBooking {
  eventId: string;
  userId: string;
  partySize: number;
  seq: number;
  joinedAt: string;
  aheadAtJoin: number;
}

/** One waiting party, in order, for the host's view. */
export interface WaitingParty {
  userId: string;
  bookingId: string;
  partySize: number;
  joinedAt: string;
}

/** The live queue in Redis. Postgres is the record; position is always the Redis rank and is never stored. */
@Injectable()
export class QueueService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * Puts the event's status in `stats:{eventId}` if Redis does not have it yet (a new event, or Redis lost its data).
   * Never overwrites: status changes (F5) write it themselves.
   */
  async ensureStatus(eventId: string, status: EventLifecycleStatus): Promise<void> {
    await this.redis.client.hsetnx(queueKeys.stats(eventId), 'status', status);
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

  /** Written right after a successful join. Not part of the script: its key has no event hash tag. */
  async saveLiveBooking(bookingId: string, booking: LiveBooking): Promise<void> {
    await this.redis.client.hset(queueKeys.booking(bookingId), {
      ...booking,
      partySize: String(booking.partySize),
      seq: String(booking.seq),
      aheadAtJoin: String(booking.aheadAtJoin),
    });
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
    };
  }

  /** Parties ahead of this person, or `null` when they are not waiting in this queue. */
  async ahead(eventId: string, userId: string): Promise<number | null> {
    return this.redis.client.zrank(queueKeys.queue(eventId), userId);
  }

  /** `ahead` and the join-time numbers for several bookings in one round trip. */
  async aheadMany(
    bookings: { bookingId: string; eventId: string; userId: string }[],
  ): Promise<{ ahead: number | null; aheadAtJoin: number | null }[]> {
    if (!bookings.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const booking of bookings) {
      pipeline.zrank(queueKeys.queue(booking.eventId), booking.userId);
      pipeline.hget(queueKeys.booking(booking.bookingId), 'aheadAtJoin');
    }
    const replies = (await pipeline.exec()) ?? [];
    return bookings.map((_, i) => {
      const ahead = replies[2 * i]?.[1] as number | null;
      const atJoin = replies[2 * i + 1]?.[1] as string | null;
      return { ahead: ahead ?? null, aheadAtJoin: atJoin === null || atJoin === undefined ? null : Number(atJoin) };
    });
  }

  /** People waiting in each event, in one round trip. */
  async waitingCounts(eventIds: string[]): Promise<number[]> {
    if (!eventIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of eventIds) pipeline.zcard(queueKeys.queue(id));
    const replies = (await pipeline.exec()) ?? [];
    return eventIds.map((_, i) => Number(replies[i]?.[1] ?? 0));
  }

  /** The person's active booking in this event, if any. */
  async activeBookingId(eventId: string, userId: string): Promise<string | null> {
    return this.redis.client.hget(queueKeys.userBooking(eventId), userId);
  }

  /** The first `limit` waiting parties, next up first. */
  async waitingParties(eventId: string, limit: number): Promise<WaitingParty[]> {
    const userIds = await this.redis.client.zrange(queueKeys.queue(eventId), 0, limit - 1);
    if (!userIds.length) return [];
    const [bookingIds, sizes] = await Promise.all([
      this.redis.client.hmget(queueKeys.userBooking(eventId), ...userIds),
      this.redis.client.hmget(queueKeys.party(eventId), ...userIds),
    ]);
    const pipeline = this.redis.client.pipeline();
    for (const bookingId of bookingIds) pipeline.hget(queueKeys.booking(bookingId ?? ''), 'joinedAt');
    const joined = (await pipeline.exec()) ?? [];
    return userIds.flatMap((userId, i) => {
      const bookingId = bookingIds[i];
      // A member without a booking id would be a broken entry; skip it rather than show a party nobody can act on.
      if (!bookingId) return [];
      const joinedAt = joined[i]?.[1];
      return [{ userId, bookingId, partySize: Number(sizes[i] ?? 1), joinedAt: typeof joinedAt === 'string' ? joinedAt : '' }];
    });
  }
}
