# packages/db (Drizzle, Neon Postgres)
- Schema in src/schema/*.ts. Change schema, run `pnpm db:generate`, READ the generated SQL, then `pnpm db:migrate` on a dev database only. Use skill db-migration.
- Migrations use DATABASE_URL_DIRECT (unpooled). Runtime uses DATABASE_URL (pooled).
- Never edit an applied migration. Destructive changes (drop, rename, type change) are two-step across releases.
- Required: UNIQUE (event_id, user_id) on bookings; indexes (event_id, seq) and (user_id, status). Keyset paging, never OFFSET.
- Export types inferred from the schema; do not duplicate them in other packages.
