import { index, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { events } from "./events.js";
import { users } from "./users.js";

/** "Notify me when the queue opens". The row stays until the person joins or the event closes (worker jobs delete it). */
export const eventNotify = pgTable(
  "event_notify",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** When the "queue is open" email went out (the worker sets it), so a retried job never emails twice. */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: "event_notify_pk", columns: [t.userId, t.eventId] }),
    // When a queue opens, the worker reads every row for that event; the primary key starts with user_id.
    index("event_notify_event_id_idx").on(t.eventId),
  ],
);

export type EventNotify = typeof eventNotify.$inferSelect;
