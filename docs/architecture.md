# Architecture (source of truth for Claude Code)

## Components
Web (Next.js) and Mobile (Expo) call the API. Only the API and worker touch Postgres and Redis.
API (NestJS) -> Redis (live queue, cache, pub/sub) and -> SQS (persist jobs). Worker consumes SQS and writes Postgres.

## Booking flow
1. Authenticated user posts `POST /book/:code`.
2. Read event from cache `event:{code}` (miss: Postgres, then cache 5 min).
3. In parallel: (a) Lua script joins Redis atomically, (b) send persist job to SQS.
4. Lua script: reject if user already in `queue:{eventId}`; reject if user has 3 active bookings; reject if party size over max; `INCR seq:{eventId}`; `ZADD NX queue:{eventId} seq userId`; `HSET party:{eventId} userId size`; return rank.
5. Worker batch-inserts into `bookings` with `ON CONFLICT (event_id, user_id) DO NOTHING`.
6. Position is never stored in Postgres: it is the Redis rank.

## Live updates
Host call-next: pop head, publish ONE message on `live:{eventId}`. Each API instance holds the SSE connections for its users, recomputes their rank (ZRANK) and ETA and pushes. No per-user pub/sub messages.

## Redis keys
| Key | Type | Purpose |
|---|---|---|
| `queue:{eventId}` | ZSET | member userId, score seq (rank 0 = next up) |
| `seq:{eventId}` | counter | strict ordering, no ties |
| `party:{eventId}` | HASH | userId -> group size |
| `stats:{eventId}` | HASH | avg_min, samples, head, status |
| `event:{code}` | JSON | event cache, 5 min TTL |
| `live:{eventId}` | PUB/SUB | one message per advance |
| `otp:{phone}` | HASH | code hash, tries, 5 min TTL |
| `rl:{phone}` / `rl:{ip}` | counter | rate limits |
Cache only what many users request at once (event by code, stats). Never cache positions or "my bookings".

## Postgres tables
- `users(id, name, phone UNIQUE, verified_at, role)`
- `events(id, host_id FK, code UNIQUE, name, place, lat NULL, lng NULL, starts_at, queue_opens_at NULL, status[draft|scheduled|open|live|paused|closed], min_per_person NULL, max_party_size, details jsonb)`
  `place` is the text the host typed and is always kept. `lat`/`lng` are optional (both or neither): the map only helps. On save, if the pin matches a known place in our map provider, store that place's id too (later); otherwise store the point as given.
  `min_per_person` is optional (the host turns it on): without it, ETA starts unknown and comes from served samples (`stats:{eventId}`).
  Lifecycle (rules in `packages/domain/src/event-lifecycle.ts`): draft -> scheduled ("Saved": queue not open) -> open ("Queued": people join) -> live (serving one by one) -> closed; paused = live on hold. Creating with "open queue now" goes straight to open. `queue_opens_at` is only a plan: nothing opens automatically, the host presses Open queue, then Start event. Joins are accepted while open or live. Only drafts can be edited (`PUT /events/:id`).
- `bookings(id, event_id FK, user_id FK, party_size, seq bigint, status[waiting|called|served|no_show|left], joined_at, called_at, served_at)`
  UNIQUE (event_id, user_id); index (event_id, seq); index (user_id, status).
Home tabs (Upcoming, Scheduled, Past, Create) are queries on these tables, not separate databases.

## Recovery
Redis lost: rebuild `queue:{eventId}` from `bookings WHERE status IN (waiting, called) ORDER BY seq`. A scheduled reconcile job compares Redis counts with Postgres.

## Scale notes (10K bookings per event)
About 17 writes/s average for a 10-minute rush. One Postgres is enough; no NoSQL. Partition `bookings` by month only past ~100M rows. Keyset paging on `seq`, never OFFSET. Lambda needs the Neon pooled URL.
