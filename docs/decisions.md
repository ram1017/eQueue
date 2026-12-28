# Decisions (add new ones at the top)

| Decision | Why | Revisit when |
|---|---|---|
| "Queue is open" alerts by email (Resend): `users.notify_email`, asked for when a phone account taps Notify me, kept for later alerts; not verified with a code (2026-12-21) | Owner's choice; no push or SMS channel exists yet; it only ever receives "the queue you asked about is open" | Abuse (alerts to strangers' addresses): verify with a code; push or SMS arrives |
| No automatic no-show (2026-12-21) | Only the host knows when someone did not come; a timer would end people who are walking up | Hosts forget to press No-show often |
| Paused hides waits but keeps joins open; Next and No-show are refused while paused; Remove works while open, live or paused (2026-12-21) | A pause has no known length; the line can still grow; removing a wrong entry should not need a start | - |
| Close empties the Redis line in one script with the status change; Postgres follows through `event-closed`; a late persisted join is ended as `left` by persist-booking (2026-12-21) | No join can slip in after the close, and no row stays `waiting` in a closed event | - |
| Host console actions live in their own module (`apps/api/src/console`) (2026-12-21) | Eight actions with Redis and job side effects; events/ keeps create, edit and read | - |
| Live refreshes at most once per second per event and instance; joins publish (2026-12-21) | The host console needs joins; a rush must not re-read the line on every join | Trackers need faster than 1 s |
| F4 includes the host's Start and Next (2026-12-21) | Without them nothing moves on the live tracker; pause, resume, close, no-show, remove and the host live feed stay in F5 | - |
| Status changes reach Postgres through a `booking-status` SQS job; the worker's UPDATE is conditional on the allowed previous status (2026-12-21) | Same path as joins; a repeat or late job does nothing; a job ahead of its insert is retried | - |
| Pace from the gap between two Nexts, per person, smoothed (`nextPace`: 30% new sample, capped at 3× the pace) (2026-12-21) | No extra host input; a long break counts as at most 3 serves | Hosts double-tap Next often: ignore samples under a few seconds |
| Live tracker: each API instance re-reads the whole line once per change and fans out to its own streams (2026-12-21) | One Redis read per change per instance, however many trackers are open | Very long lines (10K+): read only up to the deepest tracker on the instance (ranks only fall) |
| SSE ownership check in a guard, not the handler (2026-12-21) | With a global interceptor, Nest sends the 200 headers before an async `@Sse()` handler can fail, so a 404 would arrive as an empty stream | - |
| Local SQS is ElasticMQ in docker compose; `@aws-sdk/client-sqs` in api and worker; Lambda types written by hand (2026-12-21) | Same SQS API locally and in production, no account needed, starts in a second | We need other AWS services locally: LocalStack |
| A failed SQS send after a successful join still answers 201 and logs an error (2026-12-21) | Redis already gave the person their place; refusing would be worse than a missing row, which reconcile restores | Alarms show sends failing: add a retry outbox |
| `booking:{bookingId}` hash instead of `bk:{eventId}`; event keys use the `{eventId}` hash tag (2026-12-21) | `GET /bookings/:id` arrives without the event id; hash tags keep the scripts cluster-ready at no cost | - |
| F3 includes basic `GET /bookings/:id` and `GET /me/bookings` (no SSE, no ETA; both added in F4) (2026-12-21) | Without them a real join leads to a tracker that cannot find the booking | - |
| Rate limits per account and per IP, all in `packages/domain/src/rate-limits.ts`; per-IP limits about 10x wider (2026-12-20) | Venue Wi-Fi and carrier NAT put many people behind one IP; every account is a verified phone or email | Real traffic shows abuse or false refusals |
| Serving: one Next button (serve the called person, call the next) plus No-show; no skip; paused accepts joins; close ends the line as `left` (2026-12-20) | One tap per person for the host, and a "Your turn" moment for the visitor | Hosts want to serve without calling first |
| Join by code `POST /events/by-code/:code/bookings`; one event cache `event:{code}` (2026-12-20) | Same cache key as the event page, no second cache to keep in step | - |
| One ACTIVE booking per person per event; rejoining after leaving is allowed (a new row, back of the line); no cap across events (replaces "max 3 active") (2026-12-21) | Owner's rule; Postgres enforces it with a partial unique index on (event_id, user_id) WHERE status IN (waiting, called) | Rejoining is abused to hold places: add a cooldown |
| The API makes the booking id (UUID v7) and sends the persist job only after the Lua join succeeds (2026-12-20) | The job needs seq from the script; a refused join must not be saved; reads work before the row lands | - |
| Someone else's event answers 404, not 403 (2026-12-19) | Event ids cannot be probed; the contract already said "null when missing or not yours" | Shared co-host access: then 403 for "exists, not allowed" |
| QR codes with `qrcode`, built into an SVG path on the server (2026-12-19) | Widely used, no QR code in the browser bundle; dark on white with a quiet zone scans reliably | Printable posters or a branded QR |
| Sign in with a phone (SMS) or an email; each is a separate account, no linking (2026-12-19) | Email codes reach people now, while the SMS vendor and DLT registration are pending; separate accounts keep the change small | People want one account for both: add "link email/phone" with a second verification |
| Email codes through Resend's HTTP API with plain `fetch`, no SDK; replaced a Cloudflare Email Sending worker before it shipped (2026-12-19) | Free plan (100/day, 3,000/month) is enough for testing; no worker to deploy or secret to share; one HTTP call needs no library | Volume passes the free plan, or we need inbound email or a second region |
| Sessions in an httpOnly cookie, stored in Postgres (`sessions`), via `@nestjs/authentication`; not JWTs (2026-12-19) | Revocable at once (logout, sign out everywhere); survives a Redis outage so a full queue is not logged out; the cookie also authenticates SSE | Mobile app needs tokens: add bearer tokens from the same package |
| Web calls the API through its own `/api/*` rewrite (2026-12-19) | Cookie stays first-party, no CORS; `proxy.ts` forwards only the last X-Forwarded-For entry and the API trusts one proxy hop | The API gets its own public domain |
| New users name themselves after the first OTP (`/welcome`, `PUT /me`); `Me.name` is nullable (2026-12-19) | The phone is the only thing known at first sign-in; hosts need a name in the queue | - |
| Monorepo, one Postgres | shared types and rules; no sync problems | separate teams own parts |
| NestJS API + worker | modules, built-in OpenAPI, shares code with the worker | never needed to change soon |
| Neon Postgres | serverless, pooler for Lambda, branching per PR in CI | free-tier limits or cold starts hurt |
| Drizzle ORM | schema control (partial and trigram indexes), tiny bundle | the owner struggles with SQL: switch to Prisma inside `packages/db` |
| Redis sorted set for the live queue | rank is one command | none |
| Persist via SQS + Lambda | DB hiccups cannot fail a booking; bursts scale | job volume is tiny: use an in-process queue |
| No MongoDB or Cassandra | about 17 to 170 writes/s | tens of thousands of writes/s or multi-region |
| One-time codes (phone or email), no passwords | identity and abuse control | add ID checks later |
| Expo for mobile | shares TypeScript contracts and domain rules with web | native-only features needed |
| Tailwind v4, tokens in CSS | core utilities from Tailwind, custom colors in `packages/tokens/theme.css` | brand colors change: edit that one file |
