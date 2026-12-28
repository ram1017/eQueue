ALTER TABLE "event_notify" ADD COLUMN "notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "notify_email" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_notify_email_lower" CHECK ("users"."notify_email" = lower("users"."notify_email"));