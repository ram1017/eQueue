import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { bookingStatus } from "./enums.js";
import { events } from "./events.js";
import { users } from "./users.js";

/**
 * The record of every booking. The live order is the Redis sorted set: position is never stored here.
 * `seq` is the score the join script gave the booking, so a lost Redis queue can be rebuilt in the same order.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    partySize: integer("party_size").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
    status: bookingStatus("status").notNull().default("waiting"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    calledAt: timestamp("called_at", { withTimezone: true }),
    servedAt: timestamp("served_at", { withTimezone: true }),
  },
  (t) => [
    // One booking per person per event; the worker's insert relies on it (ON CONFLICT DO NOTHING).
    unique("bookings_event_user_unique").on(t.eventId, t.userId),
    // Rebuild and keyset paging walk an event's bookings in seq order.
    index("bookings_event_seq_idx").on(t.eventId, t.seq),
    // "My bookings" tabs filter by person and status.
    index("bookings_user_status_idx").on(t.userId, t.status),
    check("bookings_party_size_positive", sql`${t.partySize} > 0`),
  ],
);

export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
