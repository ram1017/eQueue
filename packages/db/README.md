# packages/db (Drizzle + Neon)
```
src/schema/   users.ts, events.ts, bookings.ts
src/client.ts createDb(url) using node-postgres
drizzle/      generated SQL migrations (committed)
drizzle.config.ts
```
Runtime uses `DATABASE_URL` (Neon pooled). Migrations use `DATABASE_URL_DIRECT`. Flow: edit schema, `pnpm db:generate`, review the SQL, `pnpm db:migrate`.
