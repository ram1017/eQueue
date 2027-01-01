/**
 * Redis key names of the live queue (docs/architecture.md, "Redis keys"), shared by the API and the worker's
 * reconcile job, so both always name the same keys. An event's keys share the hash tag
 * `{eventId}`, so a script that touches several of them still works if Redis is ever a cluster.
 */
export const queueKeys = {
  /** ZSET: member userId, score seq. Rank 0 is next up. Waiting people only. */
  queue: (eventId: string) => `queue:{${eventId}}`,
  /** Counter for the place in line: strict order, no ties. */
  seq: (eventId: string) => `seq:{${eventId}}`,
  /** HASH userId → group size. */
  party: (eventId: string) => `party:{${eventId}}`,
  /**
   * HASH: status, avg_min (minutes per person), samples, last_at (last Next, epoch ms), served and no_shows (people,
   * not parties). Scripts read the status here. Running counts for "people ahead" (`peopleAhead` in eta.ts): `joined`
   * (people who ever joined), `front` (people gone from the front of the line), `counted` (set once the counts were
   * rebuilt from the record).
   */
  stats: (eventId: string) => `stats:{${eventId}}`,
  /**
   * HASH of the party being served now: bookingId, userId, partySize, calledAt (epoch ms), admitted (the people of it
   * the host has let in, by number, e.g. '1,3'; absent until the first tick).
   */
  called: (eventId: string) => `called:{${eventId}}`,
  /** Pub/sub channel: one message whenever the line or the event's status changes. */
  live: (eventId: string) => `live:{${eventId}}`,
  /**
   * ZSET of parties that left from the MIDDLE of the line (leave, remove), score seq, member `{partySize}:{bookingId}`.
   * People behind them take them off their count; once the front of the line passes them they move into `front`.
   */
  gone: (eventId: string) => `gone:{${eventId}}`,
  /** HASH userId → bookingId of the ACTIVE booking. Removed when the booking ends, so the person can join again. */
  userBooking: (eventId: string) => `ub:{${eventId}}`,
  /**
   * HASH of one booking: eventId, userId, partySize, seq, joinedAt, aheadAtJoin, peopleBefore (`joined` when it
   * joined), status, statusAt (epoch ms of the last status change). Expires a day after it ends.
   */
  booking: (bookingId: string) => `booking:${bookingId}`,
} as const;

/** How long a finished booking's `booking:{id}` record stays (Postgres has it by then). */
export const FINISHED_BOOKING_TTL_SECONDS = 24 * 60 * 60;

/**
 * Lua: sets the place counter `seq:{eventId}` (KEYS[1]) to ARGV[1] only if it is lower, in one step, so a join running
 * at the same time is safe. The API runs it before the first join after Redis lost an event, the reconcile job on
 * every run: new joins then go behind everyone Postgres has saved.
 */
export const RAISE_SEQ_SCRIPT = `
if tonumber(redis.call('GET', KEYS[1]) or '0') < tonumber(ARGV[1]) then redis.call('SET', KEYS[1], ARGV[1]) end
`;

/**
 * Lua: rebuilds an event's "people ahead" counts (`joined`, `front`, `gone`) from every booking it ever had, in one
 * step, so a join or Next at the same time cannot slip in between. The reconcile job runs it after Redis lost a line
 * (bookings put back have no `peopleBefore`) and once for any event whose counts were never rebuilt (`counted`).
 * A party is waiting if it is in the line itself (a join since the caller read Postgres is added from the line);
 * any other booking has gone: into `front` if its seq is before the first one waiting, into `gone` after it.
 * KEYS: stats, queue, party, gone, ub. ARGV, 3 per booking: seq, partySize, bookingId.
 * Answers pairs of bookingId, peopleBefore for every waiting party: the caller writes them on `booking:{id}`.
 */
export const REBUILD_COUNTS_SCRIPT = `
local list, known = {}, {}
for i = 1, #ARGV, 3 do
  local seq = tonumber(ARGV[i])
  if not known[seq] then
    known[seq] = true
    list[#list + 1] = { seq, tonumber(ARGV[i + 1]), ARGV[i + 2] }
  end
end
local line = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
local waiting = {}
for i = 1, #line, 2 do
  local seq = tonumber(line[i + 1])
  waiting[seq] = line[i]
  if not known[seq] then
    known[seq] = true
    list[#list + 1] = { seq, tonumber(redis.call('HGET', KEYS[3], line[i]) or '1'), '' }
  end
end
table.sort(list, function(a, b) return a[1] < b[1] end)
local head = #line > 0 and tonumber(line[2]) or nil
local joined, front, answer = 0, 0, {}
redis.call('DEL', KEYS[4])
for _, booking in ipairs(list) do
  local seq, size = booking[1], booking[2]
  if waiting[seq] then
    answer[#answer + 1] = redis.call('HGET', KEYS[5], waiting[seq]) or ''
    answer[#answer + 1] = joined
  elseif head == nil or seq < head then
    front = front + size
  else
    redis.call('ZADD', KEYS[4], seq, size .. ':' .. booking[3])
  end
  joined = joined + size
end
redis.call('HSET', KEYS[1], 'joined', joined, 'front', front, 'counted', '1')
return answer
`;
