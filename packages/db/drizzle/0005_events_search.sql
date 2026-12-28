-- Trigram matching for GET /events?q= (ILIKE '%…%' on name and place). pg_trgm ships with Postgres and Neon.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "events_name_trgm_idx" ON "events" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "events_place_trgm_idx" ON "events" USING gin ("place" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "events_status_idx" ON "events" USING btree ("status");