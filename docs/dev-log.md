# Dev log

What we built, what went wrong, and how we fixed it. Newest entry first. Written for someone learning NestJS, Redis and Postgres: each entry explains new ideas in plain words.

Entry template: **Built** · **New ideas** · **Challenges and fixes** · **Decisions to review** · **Your next steps**.

---

## 2026-12-19 · F1: phone OTP sign-in

### Built
- **Your decisions:**
  - Sessions live in a cookie backed by Postgres (`@nestjs/authentication`, approved).
  - New users type their name after the first code.
  - Backend and web shipped in one change.
- **Shared rules** (`packages/domain`):
  - Phone rules: `cleanPhone`, `isValidPhone`, `toE164`, `redactPhone`.
  - OTP numbers: 6 digits, 5 minutes, 5 tries, resend after 30 s.
  - Send limits: 5 per phone per hour, 20 per IP per hour. Verify: 50 per IP per hour.
- **Contracts:** `auth.ts` (send and verify), `errors.ts` (one error shape with a stable `code`), `users.ts` (`Me.name` can be null, plus `PUT /me`).
- **Database:** migration `0001_sessions.sql` adds the `sessions` table.
- **API:**
  - `POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/logout`, `GET /me`, `PUT /me`.
  - Every route needs a session unless it is marked `@Public()`.
  - Shared `RateLimitService` (reused in F3), one error filter, a validation pipe.
  - `SmsProvider` interface; the dev version prints the code in the API terminal.
- **Web:**
  - Login and verify screens call the real API.
  - New `/welcome` name step.
  - Route guard in `src/proxy.ts`: signed-out visitors go to `/login?next=…`.
  - `getMe()` is real now; every other screen still uses mock data.
  - Browser calls go through the web app's own `/api/*`.
- **Tests:**
  - 18 domain tests and 13 API unit tests.
  - 25 API end-to-end tests: 15 auth, 3 health, 7 session-store contract.
  - 137 web tests.
  - A full manual sign-in: code → cookie → name → home page → logout.

### New ideas, in plain words
- **OTP (one-time password):** a short code sent by SMS. Proving you can read it proves you own the phone.
- **Hash / HMAC:** a one-way scramble. We store the scrambled code, not the code, so a copy of Redis is useless to an attacker. HMAC mixes in a secret (`AUTH_SECRET`) so nobody can scramble guesses to compare.
- **Session cookie:** after a correct code the API saves a session row and gives the browser a random token in a cookie. The browser sends it with every request; the API looks it up to know who you are. Logout deletes the row, so the token stops working at once.
- **httpOnly cookie:** JavaScript on the page cannot read it, so a script injected into the page cannot steal it.
- **Global guard:** a NestJS check that runs before every route. Ours answers 401 unless there is a valid session. `@Public()` opts a route out.
- **Pipe:** NestJS code that checks or transforms input before the controller sees it. Ours checks bodies against the zod contracts.
- **Exception filter:** NestJS code that turns any error into the HTTP answer. Ours always answers `{ statusCode, code, message }`.
- **Rate limit (fixed window):** a counter in Redis per action and caller, which resets after the window, e.g. 5 codes per phone per hour.
- **Lua script in Redis:** a few commands that run as one step, so two requests at the same moment cannot both "win".
- **CSRF:** a trick where another website makes your browser send a request with your cookie. The auth package refuses sign-ins and writes that come from other origins.
- **X-Forwarded-For:** a header where proxies write the original caller's IP.

### Challenges and fixes
1. **The session-store contract tests failed: "invalid input syntax for type uuid".**
   - **Cause:** the package's test suite invents user ids like `user-1`. Our `sessions.user_id` must be a real UUID that points at a user. That rule is intended: no session can point at nobody.
   - **Fix:** the test maps each invented id to a real test user and deletes them afterwards. The real store code is still what is tested.
2. **`/ready` lost its body after the error filter arrived.**
   - **Cause:** it threw an exception to answer 503, and the new filter replaced the `{ status, postgres, redis }` body with the generic error shape.
   - **Fix:** a not-ready answer is not an error. The controller now sets status 503 and returns the body. Caught by the existing e2e test.
3. **Every browser counted as the same IP.** The tests could not catch this: they call the API directly. A real request through the web app showed it.
   - **Cause:** browser calls go through the Next `/api` rewrite, which does not pass the caller's IP on. The API saw everyone as `127.0.0.1`: one shared limit of 20 codes per hour for the whole site.
   - **Fix:** `proxy.ts` now forwards the caller's IP.
4. **A client could fake its IP.**
   - **Cause:** the rewrite also passes on any `X-Forwarded-For` the client makes up, and the API trusted every private address.
   - **Fix:** the API trusts exactly one proxy hop (`trust proxy = 1`), and `proxy.ts` keeps only the last entry.
   - **Still open:** in local dev a client can still fake it, because Next does not add its own entry when one is present. **In production a load balancer or hosting platform must set `X-Forwarded-For`** (standard on AWS ALB, Vercel, Cloudflare). Per-phone limits work either way.
5. **A constructor parameter Nest could not inject.**
   - **Cause:** I gave `OtpService` a clock parameter for tests; Nest would have tried to inject it and failed at startup.
   - **Fix:** removed it before it ran; tests fake time with Vitest instead.
6. **The web typecheck failed after adding `/welcome`.**
   - **Cause:** Next.js generates route types into `.next/`, and they were stale.
   - **Fix:** `pnpm exec next typegen`. Running `pnpm dev` does this too.
7. **Blocked for me:** editing `.env` and running migrations. You renamed the secret and applied `0001`.

### Decisions to review
- **Session lifetime:** 30 days at most, ended after 14 days without a visit. Every sign-in costs an SMS, so sessions last long.
- **Rate limits:** 5 codes per phone per hour, 20 per IP per hour, 50 verify attempts per IP per hour. These are guesses: tune with real traffic. All live in `packages/domain/src/otp.ts`.
- **`AUTH_SECRET` replaces `JWT_SECRET`:** there is no JWT anymore. The secret now keys the OTP hashes.
- **Cookies locally:** the cookie is called `sid` and is not `Secure`, so phones on your Wi-Fi (http://192.168…) can sign in. In production it is `__Host-sid` and Secure. Add the phone's address to `WEB_ORIGINS` to test on it.
- **Tests on your dev database:** e2e tests use Redis database 15, which they wipe first, and your dev Postgres, deleting the users they create. A separate test database can come later.

### Your next steps
1. Try it: `pnpm dev`, open http://localhost:3000. You are sent to `/login`. Enter any valid number (e.g. 98765 43210) and read the code in the **API terminal**. After it you get the name step, then home.
2. Real SMS: choose a provider and start Indian **DLT registration** (sender ID and message template) early; it takes days. Then I add one `SmsProvider` class.
3. Put `AUTH_SECRET`, `WEB_ORIGINS` and `API_URL` (placeholders only) in `.env.example`.
4. Review and commit F1. Next slice: F2 (create event, My events).

---

## 2026-12-19 · F0: backend skeleton

### Built
- **Local services:** Postgres and Redis run in Docker (`infra/docker-compose.yml`).
- **Database schema** (`packages/db/src/schema/`): the 4 tables from `docs/architecture.md` (users, events, bookings, event_notify) with their keys, indexes and checks. First migration generated: `packages/db/drizzle/0000_init.sql`. **Not applied yet.**
- **Database client** (`packages/db/src/client.ts`): `createDb(url)` opens a connection pool and gives back `db`, `ping()` and `close()`.
- **API skeleton** (`apps/api/src/`):
  - `config/`: checks every environment variable at startup.
  - `database/`: one shared Postgres pool.
  - `redis/`: one shared Redis connection.
  - `health/`: `GET /health` and `GET /ready`.
  - OpenAPI docs at `/docs`.
  - Logs are JSON lines in production.
  - Connections close cleanly on shutdown.
- **Contract:** `packages/contracts/src/health.ts`.
- **Scripts:** `pnpm --filter api dev` (watch mode) and `pnpm --filter api typecheck`. `pnpm dev` now builds the shared packages first.
- **Tests:** 11 unit tests and 3 end-to-end (e2e) tests, all passing. The e2e tests boot the real app against Docker Postgres and Redis.
- Removed the "Hello World" scaffold.

### New ideas, in plain words
- **NestJS module:** a folder-sized unit that bundles related code: controllers answer HTTP, services hold the logic, providers are anything that can be injected. `AppModule` imports all the others.
- **Dependency injection:** a class asks for what it needs in its constructor (`@Inject(RedisService)`) and Nest hands it the single shared instance. Tests can hand it a fake instead, which is how the "Postgres is down" test works.
- **Global module:** `DatabaseModule` and `RedisModule` are marked `@Global()`, so every feature module can inject them without importing them.
- **Connection pool:** opening a Postgres connection is slow, so the pool keeps up to 10 open and lends them out per query.
- **Migration:** a SQL file that moves the database from one shape to the next. Drizzle writes it from our TypeScript schema (`pnpm db:generate`), and `pnpm db:migrate` runs it. Once applied, never edit it: write a new one.
- **Enum type:** a Postgres column that only accepts listed values (`event_status`: draft, scheduled, …).
- **Index:** a lookup structure that makes "find rows where X" fast. Without one, Postgres reads the whole table.
- **Liveness vs readiness:** `/health` means "the process is alive, don't restart me". `/ready` means "I can serve, send me traffic". Keeping them apart stops a database outage from causing restart loops.
- **PING / PONG:** the cheapest Redis command; it proves the connection works.

### Challenges and fixes
1. **The API answered 500 with "Cannot read properties of undefined (reading 'parse')".**
   - **Cause:** apps use the *built* copy of a shared package (`packages/contracts/dist`). I changed the contract source but did not rebuild it, so the new schema did not exist yet.
   - **Fix:** `pnpm --filter @equeue/contracts build`. `turbo.json` now builds packages before `pnpm dev`.
   - **Remember:** after changing anything in `packages/*`, rebuild it (or restart `pnpm dev`).
2. **drizzle-kit crashed with `ENOENT … drizzle/meta/_journal.json`.**
   - **Cause:** I regenerated the unapplied migration by deleting its files, but left an empty `meta/` folder. drizzle-kit takes the folder as "migrations exist" and looks for the journal.
   - **Fix:** remove the empty folder. Only ever regenerate a migration that is neither applied nor committed.
3. **The scaffold sent telemetry with fake keys.**
   - **Cause:** the Nest template configured NestJS Observe with the placeholder `YOUR_APP_KEY`, so it would try to send data to the vendor and be refused.
   - **Fix:** Observe is now on only when `NODE_ENV=production`, with real keys from the environment.
   - **Still pending:** `apps/worker` has the same placeholder. Fix it when the worker is built (F3).
4. **A missing index found while reading the generated SQL.**
   - **Cause:** when a host opens a queue, the worker reads `event_notify` by event, but that table's primary key starts with `user_id`, so the lookup would scan the whole table.
   - **Fix:** added `event_notify_event_id_idx`. This is why we always read the SQL before applying it.
5. **Not allowed for Claude: reading `.env` files or running `pnpm db:migrate`.** These are your project rules. I ran the tests with the URLs passed in the shell instead, and left the migration and `.env.example` to you.

### Decisions to review (schema choices the architecture left open)
- `users.name` may be empty: the first OTP sign-in only knows the phone. F1 decides when to ask for a name.
- `users.role` is an enum `customer | host`, defaulting to `customer` (from apps/api/CLAUDE.md).
- Added `created_at` to users and events (not in the architecture doc; useful for sorting and support).
- `events.details` (jsonb) holds `description`.
- Checks in the database:
  - `lat` and `lng` are both set or both empty.
  - `max_party_size` is above 0.
  - `min_per_person` is empty or above 0.
  - `party_size` is above 0.
- Foreign keys use `ON DELETE no action`: you cannot delete a user or event that still has bookings.
- The trigram index for search (needs the `pg_trgm` extension) waits for F7.
- The gaps in docs/backend-map.html (`seq` in the persist job, the `active:{userId}` key, …) are not touched by F0; they come up in F3 and F5.

### Your next steps
1. Make sure `.env.example` (and your `.env`) has these lines. Claude cannot read or edit those files:
   ```
   DATABASE_URL=postgres://equeue:equeue@localhost:5432/equeue
   DATABASE_URL_DIRECT=postgres://equeue:equeue@localhost:5432/equeue
   REDIS_URL=redis://localhost:6379
   JWT_SECRET=change-me
   # optional: PORT=4000, NODE_ENV=development
   ```
2. Read `packages/db/drizzle/0000_init.sql`, then apply it to your local database: `pnpm db:migrate`.
3. Run `pnpm --filter api dev` and open http://localhost:4000/ready and http://localhost:4000/docs.
4. Optional: link NestJS Observe (hosted tracing) with `npx @nestjs/observe link`. It only runs in production.
5. Review and commit F0. Next slice: F1 (OTP login), which needs your approval for a JWT library and a cookie parser.
