# Dev log

What we built, what went wrong, and how we fixed it. Newest entry first. Written for someone learning NestJS, Redis and Postgres: each entry explains new ideas in plain words.

Entry template: **Built** · **New ideas** · **Challenges and fixes** · **Decisions to review** · **Your next steps**.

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
