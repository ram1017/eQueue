import { Inject, Injectable } from '@nestjs/common';
import { type BookingLifecycleStatus, type EventLifecycleStatus, isActiveBooking, nextPace, peopleAhead } from '@equeue/domain';
import { RedisService } from '../redis/redis.service.js';
import { FINISHED_BOOKING_TTL_SECONDS, queueKeys, RAISE_SEQ_SCRIPT } from './queue-keys.js';

/**
 * Lua helper for the scripts that take parties out of the line: everything in `gone` (left from the middle) that the
 * front of the line has now passed is ahead of everyone still waiting, so it moves into `front`. Keeps `gone` small.
 */
const FOLD_LUA = `
local function fold(stats, queue, gone)
  local first = redis.call('ZRANGE', queue, 0, 0, 'WITHSCORES')
  local passed
  if #first == 0 then
    passed = redis.call('ZRANGE', gone, 0, -1)
    redis.call('DEL', gone)
  else
    passed = redis.call('ZRANGEBYSCORE', gone, '-inf', '(' .. first[2])
    if #passed > 0 then redis.call('ZREMRANGEBYSCORE', gone, '-inf', '(' .. first[2]) end
  end
  local people = 0
  for _, member in ipairs(passed) do people = people + tonumber(string.match(member, '^(%d+):')) end
  if people > 0 then redis.call('HINCRBY', stats, 'front', people) end
end
`;

/** Lua helper: how many people of the party being served the host has let in (`called` `admitted`, e.g. '1,3'). */
const ADMITTED_LUA = `
local function admittedCount(called)
  return select(2, string.gsub(redis.call('HGET', called, 'admitted') or '', '%d+', ''))
end
`;

/**
 * Lua helper: people in the queue who are not done yet, every member of each party counted: everyone waiting
 * (`joined` − `front` − `gone`, see `peopleAhead` in @equeue/domain) plus the people being served who are not in yet.
 * Reads no party in line. It is "in queue" on the event page, and what the next person to join has ahead of them.
 */
const PEOPLE_LUA = `${ADMITTED_LUA}
local function peopleInQueue(stats, queue, called, gone)
  local people = tonumber(redis.call('HGET', called, 'partySize') or '0') - admittedCount(called)
  if redis.call('EXISTS', queue) == 0 then return people end
  local counts = redis.call('HMGET', stats, 'joined', 'front')
  people = people + tonumber(counts[1] or '0') - tonumber(counts[2] or '0')
  for _, member in ipairs(redis.call('ZRANGE', gone, 0, -1)) do people = people - tonumber(string.match(member, '^(%d+):')) end
  return math.max(0, people)
end
`;

/**
 * Joins the line in ONE atomic step, so two people joining at the same moment can never both win the same place or
 * book twice. Statuses that accept joins: open, live, paused (`acceptsJoins` in @equeue/domain).
 * KEYS: stats, ub, queue, seq, party, called, gone. ARGV: userId, bookingId, partySize, maxPartySize.
 * Also counts the party into `joined`; what `joined` was before is the party's `peopleBefore` (see `peopleAhead`).
 * Answers { 'OK', seq, people ahead, peopleBefore } or { error code, bookingId when already in the queue }.
 */
const JOIN_SCRIPT = `${PEOPLE_LUA}
local status = redis.call('HGET', KEYS[1], 'status')
if status ~= 'open' and status ~= 'live' and status ~= 'paused' then return { 'EVENT_NOT_OPEN' } end
local existing = redis.call('HGET', KEYS[2], ARGV[1])
if existing then return { 'ALREADY_IN_QUEUE', existing } end
if tonumber(ARGV[3]) > tonumber(ARGV[4]) then return { 'PARTY_TOO_LARGE' } end
local ahead = peopleInQueue(KEYS[1], KEYS[3], KEYS[6], KEYS[7])
local seq = redis.call('INCR', KEYS[4])
redis.call('ZADD', KEYS[3], 'NX', seq, ARGV[1])
redis.call('HSET', KEYS[5], ARGV[1], ARGV[3])
redis.call('HSET', KEYS[2], ARGV[1], ARGV[2])
local before = redis.call('HINCRBY', KEYS[1], 'joined', ARGV[3]) - tonumber(ARGV[3])
return { 'OK', seq, ahead, before }
`;

/**
 * The host's "Next", in ONE atomic step: the party being served is done (it leaves `called` and `ub`, so the person
 * may join again), and the first in line is called. Only while live (`acceptsServing` in @equeue/domain).
 * The called party leaves the line from its front, so its size goes into `front`.
 * If the host ticked people of the party being served (ADMIT_SCRIPT), those were served and the rest are no-shows;
 * with no ticks the host lets parties in whole, so everyone was served.
 * KEYS: stats, queue, party, ub, called, gone. ARGV: now (epoch ms).
 * Answers { 'OK', served bookingId, people served, previous Next time, called bookingId } ('' when none),
 * or { 'INVALID_TRANSITION' } / { 'QUEUE_EMPTY' }.
 */
const NEXT_SCRIPT = `${FOLD_LUA}${ADMITTED_LUA}
if redis.call('HGET', KEYS[1], 'status') ~= 'live' then return { 'INVALID_TRANSITION' } end
local served = redis.call('HMGET', KEYS[5], 'bookingId', 'userId', 'partySize')
local head = redis.call('ZPOPMIN', KEYS[2])
if not served[1] and #head == 0 then return { 'QUEUE_EMPTY' } end
local previous = redis.call('HGET', KEYS[1], 'last_at') or ''
if served[2] then
  redis.call('HDEL', KEYS[4], served[2])
  local size = tonumber(served[3] or '1')
  local admitted = admittedCount(KEYS[5])
  served[3] = tostring(admitted > 0 and admitted or size)
  redis.call('HINCRBY', KEYS[1], 'served', served[3])
  if admitted > 0 and admitted < size then redis.call('HINCRBY', KEYS[1], 'no_shows', size - admitted) end
end
redis.call('DEL', KEYS[5])
local calledId = ''
if #head > 0 then
  local userId = head[1]
  calledId = redis.call('HGET', KEYS[4], userId) or ''
  local size = redis.call('HGET', KEYS[3], userId) or '1'
  redis.call('HDEL', KEYS[3], userId)
  redis.call('HSET', KEYS[5], 'bookingId', calledId, 'userId', userId, 'partySize', size, 'calledAt', ARGV[1])
  redis.call('HINCRBY', KEYS[1], 'front', size)
  fold(KEYS[1], KEYS[2], KEYS[6])
end
redis.call('HSET', KEYS[1], 'last_at', ARGV[1])
return { 'OK', served[1] or '', served[3] or '', previous, calledId }
`;

/**
 * The host's "No-show": the party called did not come. Ends it like a serve (it may join again) but counts a no-show
 * and takes no pace sample. Only while live, and not once someone of the party was let in. KEYS: stats, ub, called.
 * Answers { 'OK', bookingId } or { 'INVALID_TRANSITION' } / { 'NOBODY_CALLED' } / { 'ALREADY_ADMITTED' }.
 */
const NO_SHOW_SCRIPT = `${ADMITTED_LUA}
if redis.call('HGET', KEYS[1], 'status') ~= 'live' then return { 'INVALID_TRANSITION' } end
local called = redis.call('HMGET', KEYS[3], 'bookingId', 'userId', 'partySize')
if not called[1] then return { 'NOBODY_CALLED' } end
if admittedCount(KEYS[3]) > 0 then return { 'ALREADY_ADMITTED' } end
redis.call('HDEL', KEYS[2], called[2])
redis.call('DEL', KEYS[3])
redis.call('HINCRBY', KEYS[1], 'no_shows', called[3] or '1')
return { 'OK', called[1] }
`;

/**
 * The host ticks one person of the party being served: in (or not, to undo a wrong tap). One step, so two phones at the
 * door cannot lose each other's tick; the same tick twice changes nothing. Only while live, like Next. Everyone behind
 * has one person less ahead, because the counts take `admitted` off the party being served.
 * KEYS: stats, called. ARGV: bookingId, person (from 1), '1' in or '0' not.
 * Answers { 'OK' } or { 'INVALID_TRANSITION' } / { 'NOBODY_CALLED' } (not the party being served) / { 'NOT_IN_QUEUE' }
 * (the party has no such person).
 */
const ADMIT_SCRIPT = `
if redis.call('HGET', KEYS[1], 'status') ~= 'live' then return { 'INVALID_TRANSITION' } end
local called = redis.call('HMGET', KEYS[2], 'bookingId', 'partySize', 'admitted')
if called[1] ~= ARGV[1] then return { 'NOBODY_CALLED' } end
local person = tonumber(ARGV[2])
if person > tonumber(called[2] or '1') then return { 'NOT_IN_QUEUE' } end
local admitted = {}
for number in string.gmatch(called[3] or '', '%d+') do
  if tonumber(number) ~= person then admitted[#admitted + 1] = number end
end
if ARGV[3] == '1' then admitted[#admitted + 1] = ARGV[2] end
redis.call('HSET', KEYS[2], 'admitted', table.concat(admitted, ','))
return { 'OK' }
`;

/**
 * The host takes one waiting party out of the line (counted as a no-show). Only that exact booking: the person may
 * have left and joined again meanwhile. While open, live or paused. It goes into `gone` (people behind it move up).
 * KEYS: stats, queue, party, ub, gone. ARGV: userId, bookingId.
 * Answers { 'OK' } or { 'INVALID_TRANSITION' } / { 'NOT_IN_QUEUE' }.
 */
const REMOVE_SCRIPT = `${FOLD_LUA}
local status = redis.call('HGET', KEYS[1], 'status')
if status ~= 'open' and status ~= 'live' and status ~= 'paused' then return { 'INVALID_TRANSITION' } end
if redis.call('HGET', KEYS[4], ARGV[1]) ~= ARGV[2] then return { 'NOT_IN_QUEUE' } end
local seq = redis.call('ZSCORE', KEYS[2], ARGV[1])
if not seq then return { 'NOT_IN_QUEUE' } end
redis.call('ZREM', KEYS[2], ARGV[1])
local size = redis.call('HGET', KEYS[3], ARGV[1]) or '1'
redis.call('HDEL', KEYS[3], ARGV[1])
redis.call('HDEL', KEYS[4], ARGV[1])
redis.call('HINCRBY', KEYS[1], 'no_shows', size)
redis.call('ZADD', KEYS[5], seq, size .. ':' .. ARGV[2])
fold(KEYS[1], KEYS[2], KEYS[5])
return { 'OK' }
`;

/**
 * The visitor leaves (F6), whatever the event's status: only that exact active booking. A waiting party leaves the line
 * (everyone behind moves up) and goes into `gone`; a called one frees the "now serving" slot (it is already in `front`),
 * and the host presses Next. Counts no serve or no-show.
 * KEYS: queue, party, ub, called, stats, gone. ARGV: userId, bookingId. Answers { 'OK' } or { 'BOOKING_NOT_ACTIVE' }.
 */
const LEAVE_SCRIPT = `${FOLD_LUA}
if redis.call('HGET', KEYS[3], ARGV[1]) ~= ARGV[2] then return { 'BOOKING_NOT_ACTIVE' } end
local seq = redis.call('ZSCORE', KEYS[1], ARGV[1])
if seq then
  redis.call('ZREM', KEYS[1], ARGV[1])
  local size = redis.call('HGET', KEYS[2], ARGV[1]) or '1'
  redis.call('HDEL', KEYS[2], ARGV[1])
  redis.call('ZADD', KEYS[6], seq, size .. ':' .. ARGV[2])
  fold(KEYS[5], KEYS[1], KEYS[6])
elseif redis.call('HGET', KEYS[4], 'bookingId') == ARGV[2] then
  redis.call('DEL', KEYS[4])
end
redis.call('HDEL', KEYS[3], ARGV[1])
return { 'OK' }
`;

/**
 * Closing: the status becomes closed (joins stop at once) and the line is emptied, in one step. Answers the ids of
 * every booking that was still active (waiting or called): they end as `left`.
 * KEYS: stats, queue, party, ub, called, gone.
 */
const CLOSE_SCRIPT = `
redis.call('HSET', KEYS[1], 'status', 'closed')
local ids = redis.call('HVALS', KEYS[4])
redis.call('DEL', KEYS[2], KEYS[3], KEYS[4], KEYS[5], KEYS[6])
return ids
`;

/**
 * Where some people are in one event's line, read in one consistent step: the event's status and pace, the party being
 * served, `front`, and per person their rank and the people who left from the middle ahead of them (`goneBefore`).
 * Reads nothing per party in line: only `gone` entries ahead of each person, which the front folds away as it passes.
 * KEYS: stats, queue, called, gone, ub. ARGV, 2 per person: userId, bookingId (the booking must still be theirs).
 * Answers { status, avg_min, front, called bookingId, userId, partySize, calledAt, admitted, then rank (-1: not waiting),
 * goneBefore per person } ('' for a missing field).
 */
const POSITIONS_SCRIPT = `
local s = redis.call('HMGET', KEYS[1], 'status', 'avg_min', 'front')
local c = redis.call('HMGET', KEYS[3], 'bookingId', 'userId', 'partySize', 'calledAt', 'admitted')
local answer = { s[1] or '', s[2] or '', s[3] or '0', c[1] or '', c[2] or '', c[3] or '', c[4] or '', c[5] or '' }
for i = 1, #ARGV, 2 do
  local rank = -1
  local goneBefore = 0
  if redis.call('HGET', KEYS[5], ARGV[i]) == ARGV[i + 1] then
    local seq = redis.call('ZSCORE', KEYS[2], ARGV[i])
    if seq then
      rank = redis.call('ZRANK', KEYS[2], ARGV[i])
      for _, member in ipairs(redis.call('ZRANGEBYSCORE', KEYS[4], '-inf', '(' .. seq)) do
        goneBefore = goneBefore + tonumber(string.match(member, '^(%d+):'))
      end
    end
  end
  answer[#answer + 1] = rank
  answer[#answer + 1] = goneBefore
end
return answer
`;

/**
 * One event's queue in numbers, for lists and the host: { status, avg_min, served, no_shows, people in the queue }
 * ('' for a missing field). KEYS: stats, queue, called, gone.
 */
const SIZE_SCRIPT = `${PEOPLE_LUA}
local s = redis.call('HMGET', KEYS[1], 'status', 'avg_min', 'served', 'no_shows')
return { s[1] or '', s[2] or '', s[3] or '0', s[4] or '0', peopleInQueue(KEYS[1], KEYS[2], KEYS[3], KEYS[4]) }
`;

export type JoinOutcome =
  /** `ahead`: people ahead at that moment. */
  | { ok: true; seq: number; ahead: number; peopleBefore: number }
  | { ok: false; code: 'EVENT_NOT_OPEN' | 'PARTY_TOO_LARGE' }
  | { ok: false; code: 'ALREADY_IN_QUEUE'; bookingId: string };

export type NextOutcome =
  | {
      ok: true;
      /** `people`: how many of the party were served. */
      served: { bookingId: string; people: number } | null;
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
  /** People ahead when it joined. */
  aheadAtJoin: number;
  /** `joined` when it joined: everyone who had joined before it (see `peopleAhead`). `null` until reconcile sets it. */
  peopleBefore: number | null;
  status: BookingLifecycleStatus;
}

/** The party the host called and is serving now. */
export interface ServingParty {
  bookingId: string;
  userId: string;
  partySize: number;
  calledAt: string;
  /** People of the party already let in, by number (1 to `partySize`). */
  admitted: number[];
}

/** `called` `admitted` ('1,3') as numbers. */
const admittedOf = (list: string | undefined): number[] => (list ? list.split(',').map(Number) : []);

/** One waiting party, in order. */
export interface WaitingParty {
  userId: string;
  bookingId: string;
  partySize: number;
}

/** How many people are in one event's queue, and how serving has gone. All counts are people, not parties. */
export interface QueueSize {
  /** Counters for the host: people served, and no-shows (removed ones included). */
  served: number;
  noShows: number;
  /** Everyone waiting, plus the party being served. */
  inQueue: number;
  /** Learned minutes per person; `null` before the first serve when the host gave no figure. */
  minPerPerson: number | null;
  /** The status in Redis: it changes there and in Postgres together, but cached copies of the event can lag. */
  status: EventLifecycleStatus | null;
}

/** A waiting booking's place: its rank in the line, and people ahead (`null` while its count is unknown). */
export interface Place {
  rank: number;
  peopleAhead: number | null;
}

/** Everything needed for some bookings' positions and waits in one event (`positions`). */
export interface LiveState {
  eventStatus: EventLifecycleStatus | null;
  /** Minutes per person: learned from serves, or the host's own figure until then. */
  minPerPerson: number | null;
  serving: ServingParty | null;
  /** By bookingId, for the bookings asked about that are waiting. */
  places: Map<string, Place>;
}

/** The front of one event's line, for the host's console. */
export interface HostLine {
  serving: ServingParty | null;
  /** The first parties waiting, in order. */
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
      7,
      queueKeys.stats(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.queue(eventId),
      queueKeys.seq(eventId),
      queueKeys.party(eventId),
      queueKeys.called(eventId),
      queueKeys.gone(eventId),
      args.userId,
      args.bookingId,
      args.partySize,
      args.maxPartySize,
    )) as [string, ...(string | number)[]];
    const [code, first, second, third] = reply;
    if (code === 'OK') return { ok: true, seq: Number(first), ahead: Number(second), peopleBefore: Number(third) };
    if (code === 'ALREADY_IN_QUEUE') return { ok: false, code, bookingId: String(first) };
    if (code === 'EVENT_NOT_OPEN' || code === 'PARTY_TOO_LARGE') return { ok: false, code };
    throw new Error(`Unexpected join reply: ${code}`);
  }

  /** The host's Next. See NEXT_SCRIPT. */
  async next(eventId: string, nowMs: number): Promise<NextOutcome> {
    const reply = (await this.redis.client.eval(
      NEXT_SCRIPT,
      6,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
      queueKeys.gone(eventId),
      nowMs,
    )) as string[];
    const [code, servedId, servedPeople, previous, calledId] = reply;
    if (code === 'INVALID_TRANSITION' || code === 'QUEUE_EMPTY') return { ok: false, code };
    if (code !== 'OK') throw new Error(`Unexpected next reply: ${code}`);
    return {
      ok: true,
      served: servedId ? { bookingId: servedId, people: Number(servedPeople) || 1 } : null,
      previousNextAt: previous ? Number(previous) : null,
      calledBookingId: calledId || null,
    };
  }

  /** The host's No-show. See NO_SHOW_SCRIPT. */
  async noShow(
    eventId: string,
  ): Promise<{ ok: true; bookingId: string } | { ok: false; code: 'INVALID_TRANSITION' | 'NOBODY_CALLED' | 'ALREADY_ADMITTED' }> {
    const [code, bookingId] = (await this.redis.client.eval(
      NO_SHOW_SCRIPT,
      3,
      queueKeys.stats(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
    )) as string[];
    if (code === 'OK' && bookingId) return { ok: true, bookingId };
    if (code === 'INVALID_TRANSITION' || code === 'NOBODY_CALLED' || code === 'ALREADY_ADMITTED') return { ok: false, code };
    throw new Error(`Unexpected no-show reply: ${code}`);
  }

  /** The host ticks (or unticks) one person of the party being served. See ADMIT_SCRIPT. */
  async admit(
    eventId: string,
    bookingId: string,
    person: number,
    admitted: boolean,
  ): Promise<'OK' | 'INVALID_TRANSITION' | 'NOBODY_CALLED' | 'NOT_IN_QUEUE'> {
    const [code] = (await this.redis.client.eval(
      ADMIT_SCRIPT,
      2,
      queueKeys.stats(eventId),
      queueKeys.called(eventId),
      bookingId,
      person,
      admitted ? '1' : '0',
    )) as string[];
    if (code === 'OK' || code === 'INVALID_TRANSITION' || code === 'NOBODY_CALLED' || code === 'NOT_IN_QUEUE') return code;
    throw new Error(`Unexpected admit reply: ${code}`);
  }

  /** Takes one waiting booking out of the line. See REMOVE_SCRIPT. */
  async remove(eventId: string, userId: string, bookingId: string): Promise<'OK' | 'INVALID_TRANSITION' | 'NOT_IN_QUEUE'> {
    const [code] = (await this.redis.client.eval(
      REMOVE_SCRIPT,
      5,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.gone(eventId),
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
      6,
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
      queueKeys.stats(eventId),
      queueKeys.gone(eventId),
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
      6,
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.userBooking(eventId),
      queueKeys.called(eventId),
      queueKeys.gone(eventId),
    )) as string[];
  }

  /**
   * Learns from one serve: it took `minutes` for `people` people (domain `nextPace`). Read and write are two
   * steps: two hosts pressing Next in the same millisecond can lose one sample, which only nudges an estimate.
   */
  async recordServe(eventId: string, minutes: number, people: number): Promise<void> {
    const current = await this.redis.client.hget(queueKeys.stats(eventId), 'avg_min');
    const pace = nextPace(current === null ? null : Number(current), minutes / Math.max(people, 1));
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
    const { peopleBefore, ...rest } = booking;
    await this.redis.client.hset(queueKeys.booking(bookingId), {
      ...rest,
      partySize: String(booking.partySize),
      seq: String(booking.seq),
      aheadAtJoin: String(booking.aheadAtJoin),
      ...(peopleBefore !== null && { peopleBefore: String(peopleBefore) }),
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
      peopleBefore: hash.peopleBefore ? Number(hash.peopleBefore) : null,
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
   * Positions and waits for some bookings of one event (one tracker, or every tracker of the event on this instance).
   * Costs the same at any place in line: one script (POSITIONS_SCRIPT) and each booking's `peopleBefore`, in one round
   * trip. Never reads the line itself.
   */
  async positions(eventId: string, people: { userId: string; bookingId: string }[]): Promise<LiveState> {
    const pipeline = this.redis.client
      .pipeline()
      .eval(
        POSITIONS_SCRIPT,
        5,
        queueKeys.stats(eventId),
        queueKeys.queue(eventId),
        queueKeys.called(eventId),
        queueKeys.gone(eventId),
        queueKeys.userBooking(eventId),
        ...people.flatMap((person) => [person.userId, person.bookingId]),
      );
    for (const person of people) pipeline.hget(queueKeys.booking(person.bookingId), 'peopleBefore');
    const results = (await pipeline.exec()) ?? [];
    for (const [error] of results) if (error) throw error;
    const reply = results[0]![1] as (string | number)[];
    const [status, avgMin, front, calledId, calledUser, calledSize, calledAt, admitted] = reply.map(String);
    const serving: ServingParty | null =
      calledId && calledUser
        ? {
            bookingId: calledId,
            userId: calledUser,
            partySize: Number(calledSize) || 1,
            calledAt: new Date(Number(calledAt)).toISOString(),
            admitted: admittedOf(admitted),
          }
        : null;
    const places = new Map<string, Place>();
    people.forEach((person, i) => {
      const rank = Number(reply[8 + 2 * i]);
      if (rank < 0) return;
      const before = results[1 + i]![1] as string | null;
      places.set(person.bookingId, {
        rank,
        peopleAhead:
          before === null
            ? null
            : peopleAhead({
                servingPartySize: serving && serving.partySize - serving.admitted.length,
                peopleBefore: Number(before),
                front: Number(front),
                goneBefore: Number(reply[9 + 2 * i]),
              }),
      });
    });
    return {
      eventStatus: (status as EventLifecycleStatus) || null,
      minPerPerson: avgMin ? Number(avgMin) : null,
      serving,
      places,
    };
  }

  /** The party being served and the first `first` parties waiting, for the host's console (a bounded read). */
  async hostLine(eventId: string, first: number): Promise<HostLine> {
    const client = this.redis.client;
    const [serving, userIds] = await Promise.all([
      client.hgetall(queueKeys.called(eventId)),
      first > 0 ? client.zrange(queueKeys.queue(eventId), 0, first - 1) : Promise.resolve([]),
    ]);
    const [sizes, bookingIds] = userIds.length
      ? await Promise.all([client.hmget(queueKeys.party(eventId), ...userIds), client.hmget(queueKeys.userBooking(eventId), ...userIds)])
      : [[], []];
    return {
      serving:
        serving.bookingId && serving.userId
          ? {
              bookingId: serving.bookingId,
              userId: serving.userId,
              partySize: Number(serving.partySize) || 1,
              calledAt: new Date(Number(serving.calledAt)).toISOString(),
              admitted: admittedOf(serving.admitted),
            }
          : null,
      waiting: userIds.map((userId, i) => ({ userId, bookingId: bookingIds[i] ?? '', partySize: Number(sizes[i]) || 1 })),
    };
  }

  /** People in the queue, the learned pace and the counters of each event, in one round trip. */
  async queueSizes(eventIds: string[]): Promise<QueueSize[]> {
    if (!eventIds.length) return [];
    const pipeline = this.redis.client.pipeline();
    for (const id of eventIds) {
      pipeline.eval(SIZE_SCRIPT, 4, queueKeys.stats(id), queueKeys.queue(id), queueKeys.called(id), queueKeys.gone(id));
    }
    const replies = (await pipeline.exec()) ?? [];
    return replies.map(([error, reply]) => {
      if (error) throw error;
      const [status, pace, served, noShows, inQueue] = (reply as (string | number)[]).map(String);
      return {
        inQueue: Number(inQueue),
        served: Number(served),
        noShows: Number(noShows),
        minPerPerson: pace ? Number(pace) : null,
        status: (status as EventLifecycleStatus) || null,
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
