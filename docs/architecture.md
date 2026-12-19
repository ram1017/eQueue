# Architecture (source of truth for Claude Code)

## Components
Web (Next.js) and Mobile (Expo) call the API. Only the API and worker touch Postgres and Redis.
API (NestJS) -> Redis (live queue, cache, pub/sub) and -> SQS (persist jobs). Worker consumes SQS and writes Postgres.

## Booking flow
1. Authenticated user posts `POST /events/:id/bookings` with `{ partySize }` (contract `JoinQueueRequest`).
2. Read event from cache `event:{code}` (miss: Postgres, then cache 5 min).
3. In parallel: (a) Lua script joins Redis atomically, (b) send persist job to SQS.
4. Lua script: reject unless the event is `open` or `live` (`stats:{eventId}` status); reject if user already in `queue:{eventId}`; reject if user has 3 active bookings; reject if party size over max; `INCR seq:{eventId}`; `ZADD NX queue:{eventId} seq userId`; `HSET party:{eventId} userId size`; return rank.
5. Worker batch-inserts into `bookings` with `ON CONFLICT (event_id, user_id) DO NOTHING`.
6. Position is never stored in Postgres: it is the Redis rank.

## Event lifecycle: what host and visitor see
Rules: `packages/domain/src/event-lifecycle.ts`. Nothing changes stage on its own; the host presses each step.

| Status (host label) | Host does | Visitor sees and can do | Booking card / tracker |
|---|---|---|---|
| `draft` (Draft) | Finish the form (`PUT /events/:id`) | Nothing: drafts are never public | - |
| `scheduled` (Saved) | Open queue (`POST /events/:id/open-queue`) | Event page by code or search, "Not open yet". Cannot join. Can tap Notify me (`PUT/DELETE /events/:id/notify`) | - |
| `open` (Queued) | Start event (`POST /events/:id/start`); sees the queue read-only | Join (`POST /events/:id/bookings`) | Queued: place in line (#N) and event start time, no countdown, no ETA |
| `live` (Live) | Serve next (`POST /events/:id/next`), remove a party (`POST /events/:id/queue/:bookingId/remove`) | Join | Live: people ahead counts down, ETA once the pace is known |
| `closed` (Finished) | - | Event page says finished | History: Served / No-show / Left |

- A booking exists only from the moment of joining an open or live queue, so `ahead` (the Redis rank) is always known while active; `etaMinutes` and `arriveBy` stay null until the event is `live` and a pace is known (`min_per_person`, or served samples).
- Removed by the host = `no_show`; served = `served`; the visitor leaving = `left` (`POST /bookings/:id/leave`).
- Notify me: table `event_notify(user_id FK, event_id FK, created_at)`, PK (user_id, event_id). Allowed only while `scheduled`. When the host opens the queue, the worker sends the notifications (channel TBD: push or SMS); the row stays until the visitor joins or the event closes, so Activity can show "Waiting to open" and then "you can join now". `GET /me/notify` lists them.
- Visitor endpoints: `GET /events/by-code/:code` (contract `EventPage`: never a draft; includes the visitor's `notify` and `myBookingId`), `GET /me/bookings?tab=upcoming|past`, `GET /bookings/:id`.
- Host endpoints: `POST /events`, `PUT /events/:id`, `GET /me/events`, `GET /me/events/:id` (contract `HostEvent`, with the queue), and the steps above. Each step answers with `HostEvent`; a step the status does not allow is 409.
- Built in F2 (`apps/api/src/events`): create (code from `generateEventCode` with secure randomness; on a UNIQUE clash draw again, up to 5 times), edit drafts (`UPDATE … WHERE status = 'draft'`, else 409 `NOT_A_DRAFT`), list and read your own. `startsAt` must be in the future by the API clock (400 `STARTS_IN_PAST`). Someone else's event answers 404 `EVENT_NOT_FOUND`, like a missing one. `inQueue`, `estWaitMinutes` and `queue` stay 0/empty until F3 adds Redis. The web shows the event link as a QR (`qrcode`, drawn on the server).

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
| `otp:{channel}:{address}` | HASH | HMAC of the code (keyed with `AUTH_SECRET`), tries, sentAt; 5 min TTL. `otp:phone:+919876543210` or `otp:email:asha@example.com` |
| `rl:{action}:{subject}` | counter | fixed-window rate limits, e.g. `rl:otp-send:phone:+91…`, `rl:otp-send:email:a@b.com`, `rl:otp-send:ip:203.0.113.7`, `rl:otp-verify:ip:…` (`RateLimitService`) |
Cache only what many users request at once (event by code, stats). Never cache positions or "my bookings".

## Postgres tables
- `users(id, name NULL, phone UNIQUE NULL, email UNIQUE NULL, verified_at, role, created_at)`: a row has a phone or an email (check `users_contact_present`); a phone account and an email account are separate users. Emails are stored lower-case (check `users_email_lower`). `name` stays null until the person sets it after the first sign-in.
- `sessions(id = SHA-256 of the cookie token, user_id FK ON DELETE CASCADE, created_at, expires_at, last_active_at, mfa, metadata)`: browser sessions for `@nestjs/authentication` (30 days absolute, 14 days idle). Only the API writes it.
- `events(id, host_id FK, code UNIQUE, name, place, lat NULL, lng NULL, starts_at, queue_opens_at NULL, status[draft|scheduled|open|live|paused|closed], min_per_person NULL, max_party_size, details jsonb)`
  `place` is the text the host typed and is always kept. `lat`/`lng` are optional (both or neither): the map only helps. On save, if the pin matches a known place in our map provider, store that place's id too (later); otherwise store the point as given.
  `min_per_person` is optional (the host turns it on): without it, ETA starts unknown and comes from served samples (`stats:{eventId}`).
  Lifecycle (rules in `packages/domain/src/event-lifecycle.ts`): draft -> scheduled ("Saved": queue not open) -> open ("Queued": people join) -> live (serving one by one) -> closed; paused = live on hold. Creating with "open queue now" goes straight to open. `queue_opens_at` is only a plan: nothing opens automatically, the host presses Open queue, then Start event. Joins are accepted while open or live. Only drafts can be edited (`PUT /events/:id`).
- `bookings(id, event_id FK, user_id FK, party_size, seq bigint, status[waiting|called|served|no_show|left], joined_at, called_at, served_at)`
  UNIQUE (event_id, user_id); index (event_id, seq); index (user_id, status).
Home tabs (Upcoming, Scheduled, Past, Create) are queries on these tables, not separate databases.

## Sign-in (F1)
One field takes a phone or an email (`parseContact` in `packages/domain`: an @ means email). `POST /auth/otp/send {contact}` → code in `otp:{channel}:{address}`; a phone goes through `SmsProvider` (console in dev, vendor TBD), an email through `EmailSender` → Resend's HTTP API (`POST https://api.resend.com/emails` with `RESEND_API_KEY`, sender `EMAIL_FROM`; text in `apps/api/src/auth/otp-email.ts`; console in dev when the key is unset). `POST /auth/otp/verify` → upsert the user, create a session, set the `sid` cookie (`__Host-sid` in production). Every route needs a session unless marked `@Public()`. The web app calls the API through its `/api/*` rewrite; `apps/web/src/proxy.ts` guards pages and forwards the client IP. Production needs a load balancer or platform that sets `X-Forwarded-For`.

## Recovery
Redis lost: rebuild `queue:{eventId}` from `bookings WHERE status IN (waiting, called) ORDER BY seq`. A scheduled reconcile job compares Redis counts with Postgres.

## Scale notes (10K bookings per event)
About 17 writes/s average for a 10-minute rush. One Postgres is enough; no NoSQL. Partition `bookings` by month only past ~100M rows. Keyset paging on `seq`, never OFFSET. Lambda needs the Neon pooled URL.
