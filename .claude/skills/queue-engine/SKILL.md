---
name: queue-engine
description: Work on the live queue: Redis keys, atomic booking join, call-next, pub/sub live updates, ETA and rebuild from Postgres. Use for any change to booking order, limits or live position.
---
# Queue engine
Read `docs/architecture.md` (Booking flow, Redis keys) first.
**Invariants**
- Redis `queue:{eventId}` ZSET (member userId, score seq) is the live truth; Postgres `bookings` is the record. Position = ZRANK + 1, never stored.
- Join is ONE Lua script: reject if already queued, reject if user has 3 active bookings, reject if party size over the event max, then `INCR seq`, `ZADD NX`, `HSET party`. Return rank. No read-then-write in application code.
- Booking writes Redis and sends the persist job in parallel. The user's success depends on Redis, not on Postgres.
- Call-next pops the head, sets booking status, updates stats, and publishes ONE message on `live:{eventId}`. API instances recompute ranks for their own SSE connections. Never publish per user.
- ETA: `ahead = sum of party sizes before you`, `wait = ahead x avg_min`, `avg = 0.3 x sample + 0.7 x avg`, sample capped at 3x avg. The logic lives in `@equeue/domain` with tests. Log predicted vs actual wait per booking (future AI data).
- Caching: `event:{code}` 5 min, stats 1-2 s. Never cache positions.
- Recovery: if Redis loses a queue, rebuild from `bookings` (waiting, called) ordered by seq; a reconcile job compares counts.
**Process**: write a test with concurrent joins first; run it; then change. Ask before changing a key name or the Lua script contract. Update docs/architecture.md in the same change.
