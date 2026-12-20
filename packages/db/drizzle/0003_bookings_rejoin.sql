CREATE UNIQUE INDEX "bookings_event_user_active_uniq" ON "bookings" USING btree ("event_id","user_id") WHERE "bookings"."status" in ('waiting', 'called');--> statement-breakpoint
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_event_user_unique";
