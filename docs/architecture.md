# Architecture (source of truth for Claude Code)

## Components
Web (Next.js) and Mobile (Expo) call the API. Only the API and worker touch Postgres and Redis.
API (NestJS) -> Redis (live queue, cache, pub/sub) and -> SQS (persist jobs). Worker consumes SQS and writes Postgres.

## Booking flow
Built in F3 (`apps/api/src/bookings`, `queue`, `jobs`; `apps/worker/src/handlers/persist-booking.ts`).
1. Authenticated user posts `POST /events/by-code/:code/bookings` with `{ partySize }` (contract `JoinQueueRequest`). By code, so the API reads the same cache as the event page.
2. Rate limits `JOIN_LIMITS` (per user, per IP; `packages/domain/src/rate-limits.ts`), counted on every attempt. Read the event from cache `event:{code}` (miss: Postgres, then cache 5 min; drafts are never cached or shown). `HSETNX stats:{eventId} status` from the event, so a new event (or a Redis that lost its data) has a status for the script.
3. The API makes the booking id (`uuidv7` in `packages/domain`: starts with the time, so ids sort by join time).
4. Lua join script, one atomic step: reject unless the event accepts joins (`stats:{eventId}` status `open`, `live` or `paused`); reject if `ub:{eventId}` already has the user (one active booking per person per event, answered with their `bookingId`; after leaving or being served they can join again, as a new booking at the back of the line; a person may queue in any number of events); reject if party size over max; `INCR seq:{eventId}`; `ZADD NX queue:{eventId} seq userId`; `HSET party:{eventId} userId size`; `HSET ub:{eventId} userId bookingId`; return rank and seq.
5. `HSET booking:{bookingId}` (eventId, userId, partySize, seq, joinedAt, aheadAtJoin). Outside the script because its key has no event hash tag.
6. Only after the script succeeds: send the persist job `{ bookingId, eventId, userId, partySize, seq, joinedAt }` to SQS. A refused join never sends a job. The answer to the user depends only on Redis: if the send fails, the API logs an error and still answers 201; the reconcile job (hardening) will find the missing row.
7. Worker batch-inserts into `bookings` with the given id and `ON CONFLICT (id) DO NOTHING`, so a repeated job does nothing, and deletes the person's `event_notify` row for that event. If the batch insert fails it saves one at a time, and only the records that fail are retried. A rejoin can reach the worker before the old booking's `left` update; the partial unique index then refuses it (`23505`), and that record is retried after the update. After 5 tries a message moves to `persist-booking-dlq`.
8. Position is never stored in Postgres: it is the Redis rank.
9. Until the row lands, `GET /bookings/:id` answers from Redis (`booking:{bookingId}` and the rank); the booking id is known, so there is no 404 gap. `GET /me/bookings` reads Postgres, so a booking appears there once saved (normally well under a second).
10. Local: SQS is ElasticMQ in `infra/docker-compose.yml` (queues in `infra/elasticmq.conf`); `apps/worker/src/main.ts` long-polls it. Production: Lambda with an SQS trigger and ReportBatchItemFailures (`apps/worker/src/lambda.ts`).

## Event lifecycle: what host and visitor see
Rules: `packages/domain/src/event-lifecycle.ts`. Nothing changes stage on its own; the host presses each step.

| Status (host label) | Host does | Visitor sees and can do | Booking card / tracker |
|---|---|---|---|
| `draft` (Draft) | Finish the form (`PUT /events/:id`) | Nothing: drafts are never public | - |
| `scheduled` (Saved) | Open queue (`POST /events/:id/open-queue`) | Event page by code or search, "Not open yet". Cannot join. Can tap Notify me (`PUT/DELETE /events/:id/notify`) | - |
| `open` (Queued) | Start event (`POST /events/:id/start`); can remove a waiting party | Join (`POST /events/by-code/:code/bookings`) | Queued: place in line (#N) and event start time, no countdown, no ETA |
| `live` (Live) | Next (`POST /events/:id/next`), No-show (`POST /events/:id/no-show`), remove a waiting party (`POST /events/:id/queue/:bookingId/remove`), Pause (`POST /events/:id/pause`) | Join | Live: people ahead counts down, ETA once the pace is known; "Your turn" when called |
| `paused` (Paused) | Resume (`POST /events/:id/resume`); can remove a waiting party; no Next or No-show | Join (the line keeps growing) | Paused: place in line, ETA hidden |
| `closed` (Finished) | Close (`POST /events/:id/close`) from saved, queued, live or paused (asks first) | Event page says finished | History: Served / No-show / Left ("Event closed" on the tracker when the close ended it) |

- A booking exists only from the moment of joining an open or live queue, so `ahead` (the Redis rank) is always known while active; `etaMinutes` and `arriveBy` stay null until the event is `live` and a pace is known (`min_per_person`, or served samples).
- Serving (rules: `packages/domain/src/booking-lifecycle.ts`): one **Next** button marks the person currently `called` as `served` (if any) and calls the head of the line (`waiting` → `called`, "Your turn"). **No-show** ends the called person as `no_show`; **Remove** does the same for someone still waiting. There is no separate skip: skipping is a no-show. Serving only while `live`.
- The visitor leaving = `left` (`POST /bookings/:id/leave`). Closing the event ends everyone still `waiting` or `called` as `left`.
- Notify me: table `event_notify(user_id FK, event_id FK, created_at, notified_at)`, PK (user_id, event_id). Allowed only while `scheduled`, and only with an email to send the alert to: `users.notify_email` (set with `PUT /me/notify-email`; the web asks for it when the API answers 409 `NOTIFY_EMAIL_REQUIRED`), else the sign-in email. Not verified with a code: it only ever receives "the queue is open". When the host opens the queue the API sends `notify-queue-open { eventId }`; the worker emails 100 people per Resend batch call (pausing 600 ms between calls: Resend allows 2 requests a second), sets `notified_at` on each row, and sends each batch with an idempotency key, so a retry never emails anyone twice. Nothing is sent if the event closed first. The row stays until the visitor joins (persist-booking deletes it) or the event closes (event-closed deletes it), so Activity can show "Waiting to open" and then "you can join now". `GET /me/notify` lists them.
- Host console (F5, `apps/api/src/console`): Open queue, Start, Pause, Resume and Close are one conditional `UPDATE events SET status … WHERE status IN (allowed)` (two presses cannot both win), then Redis `stats status`, `DEL event:{code}`, one `PUBLISH`. **Close** runs one Redis script that sets the status and empties the line (`HVALS ub` for the bookings still active, then `DEL` queue, party, ub, called), marks those `booking:{id}` as `left`, and sends `event-closed { eventId, at }`: the worker ends every `waiting`/`called` row as `left` and deletes the event's Notify me rows. A join saved after that job (it reached Redis just before the close) is ended as `left` by persist-booking itself. **No-show** (live only; 409 `NOBODY_CALLED` when nobody is called) and **Remove** (open, live or paused; 404 `NOT_IN_QUEUE` when that booking is not waiting) are Redis scripts that end the booking as `no_show` and count it in `stats no_shows`; a `booking-status` job follows. `HostEvent` carries `served`, `noShows` and `paceMinutes` for the console's tiles.
- Visitor endpoints: `GET /events/by-code/:code` (contract `EventPage`: never a draft; includes the visitor's `notify` and `myBookingId`), `GET /me/bookings?tab=upcoming|past`, `GET /bookings/:id`.
- Host endpoints: `POST /events`, `PUT /events/:id`, `GET /me/events`, `GET /me/events/:id` (contract `HostEvent`, with the queue), and the steps above. Each step answers with `HostEvent`; a step the status does not allow is 409.
- Built in F2 (`apps/api/src/events`): create (code from `generateEventCode` with secure randomness; on a UNIQUE clash draw again, up to 5 times), edit drafts (`UPDATE … WHERE status = 'draft'`, else 409 `NOT_A_DRAFT`), list and read your own. `startsAt` must be in the future by the API clock (400 `STARTS_IN_PAST`). Someone else's event answers 404 `EVENT_NOT_FOUND`, like a missing one. `inQueue`, `estWaitMinutes` and `queue` stay 0/empty until F3 adds Redis. The web shows the event link as a QR (`qrcode`, drawn on the server).

## Live updates
Built in F4 (`apps/api/src/live`, `queue/queue.service.ts`, `queue/live-numbers.ts`; `apps/worker/src/handlers/booking-status.ts`; web `useLiveBooking`).
1. Host **Start** (`POST /events/:id/start`): conditional `UPDATE ... WHERE status = 'open'` (two presses cannot both win), then `HSET stats:{eventId} status live` (and `HSETNX avg_min` from the host's minutes per person), `DEL event:{code}`, `PUBLISH live:{eventId}`.
2. Host **Next** (`POST /events/:id/next`): one Lua script, only while `live`: the party in `called:{eventId}` is done (`HDEL ub` so they can rejoin, `DEL called`), `ZPOPMIN` the head into `called:{eventId}` (bookingId, userId, partySize, calledAt), `HSET stats last_at`. Refuses with `INVALID_TRANSITION` (not live) or `QUEUE_EMPTY` (nobody called and nobody waiting).
3. Pace: the served party was called by the previous Next, so `now − last_at` is how long serving them took; `nextPace` (`packages/domain/src/eta.ts`) folds it into `stats avg_min` (minutes per person). A first Next has no sample.
4. `HSET booking:{id} status` for the served (expires a day later; Postgres has it by then) and the called booking, then `PUBLISH live:{eventId}` once, then `booking-status` jobs `{ bookingId, status, at }` to SQS. A failed send is logged; Redis has already decided.
5. Worker: conditional `UPDATE bookings SET status, called_at/served_at WHERE status IN (statuses that can become it)`, so a repeat or late job does nothing. No row yet (the persist job is behind): the record fails and is retried. After 5 tries: `booking-status-dlq`.
6. Each API instance has ONE Redis subscriber and holds its own SSE connections (`GET /bookings/:id/live` for trackers, `GET /me/events/:id/live` for the host console, F5). Joins publish too, so the host sees new people. Refreshes per event are at most one per second: a rush of joins costs one read of the line per second per instance. On a `live:{eventId}` message it reads the line once (`liveState`: stats, `called`, the queue with party sizes and booking ids) and sends each of its trackers in that event a `booking` event (the `BookingSummary`) only when status, ahead, ETA or event status changed. Refreshes of one event never overlap; changes meanwhile cause one more. A finished booking gets its last message and the stream ends. A `ping` every 15 s keeps proxies from closing quiet streams. Ownership is checked in a guard (`OwnBookingGuard`), before any interceptor, so a wrong id is a plain 404.
7. Numbers (`liveNumbers`): `ahead` = parties before you in line (the party being served is not in line). While `live`: ETA = (party being served + party sizes before you) × minutes per person, rounded up; arrive by = now + max(ETA − 5, 0) min. Before the start, and while paused: place only, no ETA. Called: ahead 0, ETA 0. `estWaitMinutes` on event cards: parties in line × pace (party sizes are not read for lists).
8. Web: the tracker page renders the booking on the server, then `useLiveBooking` opens an `EventSource` on `/api/bookings/:id/live` (streams through the Next rewrite), reconnects with a growing wait (1 s … 30 s), and stops once the booking is finished.

## Redis keys
An event's keys contain `{eventId}` with literal braces: a Redis Cluster hash tag, so the scripts that touch several of them keep working on a cluster. Names: `apps/api/src/queue/queue-keys.ts`.

| Key | Type | Purpose |
|---|---|---|
| `queue:{eventId}` | ZSET | member userId, score seq (rank 0 = next up); waiting only |
| `called:{eventId}` | HASH | the party called now ("Your turn"): bookingId, userId, partySize, calledAt (ms); absent when nobody is called |
| `seq:{eventId}` | counter | strict ordering, no ties |
| `party:{eventId}` | HASH | userId -> group size |
| `booking:{bookingId}` | HASH | one booking: eventId, userId, partySize, seq, joinedAt, aheadAtJoin, status. Host actions and `GET /bookings/:id` arrive with a bookingId, before the Postgres row may exist. Its status is ahead of Postgres (the worker follows); expires a day after the booking ends |
| `ub:{eventId}` | HASH | userId -> bookingId of the ACTIVE booking: "already in this queue?" check and the visitor's own booking. `HDEL` when the booking ends (served, no-show, left, close), so the person can join again |
| `stats:{eventId}` | HASH | status, avg_min (minutes per person: the host's figure, then learned), samples, last_at (last Next, ms), served, no_shows (removed parties included) |
| `event:{code}` | JSON | event cache, 5 min TTL; the only event cache (join is by code). `DEL` on every status change |
| `live:{eventId}` | PUB/SUB | one message per change (Next, Start, and later every status change); each API instance re-reads the line |
| `otp:{channel}:{address}` | HASH | HMAC of the code (keyed with `AUTH_SECRET`), tries, sentAt; 5 min TTL. `otp:phone:+919876543210` or `otp:email:asha@example.com` |
| `rl:{action}:{subject}` | counter | fixed-window rate limits, e.g. `rl:otp-send:phone:+91…`, `rl:otp-send:email:a@b.com`, `rl:otp-send:ip:203.0.113.7`, `rl:otp-verify:ip:…`, `rl:lookup:user:{userId}`, `rl:lookup-miss:user:{userId}`, `rl:join:user:{userId}`, `rl:join:ip:…` (`RateLimitService`; every number in `packages/domain/src/rate-limits.ts`) |
Cache only what many users request at once (event by code, stats). Never cache positions or "my bookings".

## Postgres tables
- `users(id, name NULL, phone UNIQUE NULL, email UNIQUE NULL, verified_at, role, created_at)`: a row has a phone or an email (check `users_contact_present`); a phone account and an email account are separate users. Emails are stored lower-case (check `users_email_lower`). `name` stays null until the person sets it after the first sign-in. `notify_email` (lower case, check `users_notify_email_lower`, not unique) is where alerts go when the person gave one; it is not a sign-in contact.
- `sessions(id = SHA-256 of the cookie token, user_id FK ON DELETE CASCADE, created_at, expires_at, last_active_at, mfa, metadata)`: browser sessions for `@nestjs/authentication` (30 days absolute, 14 days idle). Only the API writes it.
- `events(id, host_id FK, code UNIQUE, name, place, lat NULL, lng NULL, starts_at, queue_opens_at NULL, status[draft|scheduled|open|live|paused|closed], min_per_person NULL, max_party_size, details jsonb)`
  `place` is the text the host typed and is always kept. `lat`/`lng` are optional (both or neither): the map only helps. On save, if the pin matches a known place in our map provider, store that place's id too (later); otherwise store the point as given.
  `min_per_person` is optional (the host turns it on): without it, ETA starts unknown and comes from served samples (`stats:{eventId}`).
  Lifecycle (rules in `packages/domain/src/event-lifecycle.ts`): draft -> scheduled ("Saved": queue not open) -> open ("Queued": people join) -> live (serving one by one) -> closed; paused = live on hold. Creating with "open queue now" goes straight to open. `queue_opens_at` is only a plan: nothing opens automatically, the host presses Open queue, then Start event. Joins are accepted while open or live. Only drafts can be edited (`PUT /events/:id`).
- `bookings(id, event_id FK, user_id FK, party_size, seq bigint, status[waiting|called|served|no_show|left], joined_at, called_at, served_at)`
  Unique (event_id, user_id) only WHERE status IN (waiting, called): one active booking per person per event, rejoining after it ends makes a new row. Index (event_id, seq); index (user_id, status).
Home tabs (Upcoming, Scheduled, Past, Create) are queries on these tables, not separate databases.

## Sign-in (F1)
One field takes a phone or an email (`parseContact` in `packages/domain`: an @ means email). `POST /auth/otp/send {contact}` → code in `otp:{channel}:{address}`; a phone goes through `SmsProvider` (console in dev, vendor TBD), an email through `EmailSender` → Resend's HTTP API (`POST https://api.resend.com/emails` with `RESEND_API_KEY`, sender `EMAIL_FROM`; text in `apps/api/src/auth/otp-email.ts`; console in dev when the key is unset). `POST /auth/otp/verify` → upsert the user, create a session, set the `sid` cookie (`__Host-sid` in production). Every route needs a session unless marked `@Public()`. The web app calls the API through its `/api/*` rewrite; `apps/web/src/proxy.ts` guards pages and forwards the client IP. Production needs a load balancer or platform that sets `X-Forwarded-For`.

## Recovery
Redis lost: rebuild `queue:{eventId}` from `bookings WHERE status = 'waiting' ORDER BY seq`, `called:{eventId}` from the `called` row, `party`, `ub` and `booking:{id}` from the same rows, and `seq:{eventId}` from the highest saved seq. A scheduled reconcile job compares Redis counts with Postgres.

## Scale notes (10K bookings per event)
About 17 writes/s average for a 10-minute rush. One Postgres is enough; no NoSQL. Partition `bookings` by month only past ~100M rows. Keyset paging on `seq`, never OFFSET. Lambda needs the Neon pooled URL.
