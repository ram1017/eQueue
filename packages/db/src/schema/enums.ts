import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Postgres enum types. The values must match `EVENT_STATUSES` in @equeue/domain and `BookingStatusSchema` in
 * @equeue/contracts; apps/api/src/database/schema-sync.spec.ts fails if they drift apart.
 * Adding a value later is a new migration (`ALTER TYPE … ADD VALUE`); removing one is a two-step change.
 */
export const eventStatus = pgEnum("event_status", ["draft", "scheduled", "open", "live", "paused", "closed"]);

export const bookingStatus = pgEnum("booking_status", ["waiting", "called", "served", "no_show", "left"]);

/** apps/api/CLAUDE.md: roles are customer and host. Every verified user may host; the role only marks who has. */
export const userRole = pgEnum("user_role", ["customer", "host"]);
