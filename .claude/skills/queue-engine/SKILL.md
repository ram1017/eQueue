---
name: queue-engine
description: Work on the live queue: Redis keys, atomic booking join, call-next, pub/sub live updates, ETA and rebuild from Postgres. Use for any change to booking order, limits or live position.
---
# Queue engine
Read `docs/architecture.md` (Booking flow, Redis keys) first.
**Invariants**
- Redis `queue:{eventId}` ZSET (member userId, score seq) is the live truth; Postgres `bookings` is the record. Position = ZRANK + 1, never stored. `booking:{bookingId}` (eventId, userId, partySize, seq, joinedAt, aheadAtJoin) and `ub:{eventId}` (userId -> bookingId) translate ids; the API makes the booking id (`uuidv7`). Key names: `apps/api/src/queue/queue-keys.ts`; event keys use the `{eventId}` hash tag.
- Join is ONE Lua script: reject unless status accepts joins (open, live, paused), reject if `ub:{eventId}` has the user (one ACTIVE booking per event; every script that ends a booking does `HDEL ub`, so the person can rejoin at the back), reject if party size over the event max, then `INCR seq`, `ZADD NX`, `HSET party`, `HSET ub` (the API writes `booking:{id}` right after). Return rank and seq. No read-then-write in application code. No cap on how many events a person joins.
- The persist job is sent only after the script succeeds, with seq and bookingId. The user's success depends on Redis, not on Postgres.
- Next (one script): mark the `called:{eventId}` person served, pop the head into `called`, update stats, publish ONE message on `live:{eventId}`. No-show ends the called person. Rules in `@equeue/domain` `booking-lifecycle.ts`. API instances recompute ranks for their own SSE connections. Never publish per user.
- ETA: `ahead = sum of party sizes before you`, `wait = ahead x avg_min`, `avg = 0.3 x sample + 0.7 x avg`, sample capped at 3x avg. The logic lives in `@equeue/domain` with tests. Log predicted vs actual wait per booking (future AI data).
- Caching: `event:{code}` 5 min (join is by code, so it is the only event cache; DEL on every status change), stats 1-2 s. Never cache positions.
- Recovery: if Redis loses a queue, rebuild from `bookings` (waiting, called) ordered by seq; a reconcile job compares counts.
**Process**: write a test with concurrent joins first; run it; then change. Ask before changing a key name or the Lua script contract. Update docs/architecture.md in the same change.
