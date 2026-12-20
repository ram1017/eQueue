---
name: db-migration
description: Change the Postgres schema with Drizzle on Neon safely: edit schema, generate, review SQL, apply on a dev database. Use for any table, column or index change.
---
# Drizzle migration
1. Describe the change and why. Destructive (drop, rename, type change)? Plan it as two releases: add new and backfill, then remove old.
2. Edit `packages/db/src/schema/*.ts` only. Keep: the partial unique index on bookings (event_id, user_id) WHERE status IN (waiting, called); indexes (event_id, seq) and (user_id, status). Use partial or trigram indexes in the schema when needed (search by event name uses trigram).
3. `pnpm db:generate`. Open the new SQL file in `packages/db/drizzle/` and read every statement. Check locks on big tables, defaults on new NOT NULL columns, index creation. Never hand-edit an applied migration.
4. Apply to a local or Neon dev branch only (`pnpm db:migrate`, which uses `DATABASE_URL_DIRECT`). The owner runs staging and production.
5. Update dependent code: contracts if the shape changed, API queries, seed data, and docs/architecture.md tables.
6. Add or adjust tests that hit the new columns. Report: SQL summary, risks, rollback note.
Runtime uses the pooled URL; migrations use the direct URL. Do not mix them.
