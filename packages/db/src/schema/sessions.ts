import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users.js";

/**
 * Browser sign-in sessions (decision 2026-12-19: server sessions in Postgres, not JWTs). The cookie holds a random
 * token; only its SHA-256 is stored here, as `id`, so a leaked table cannot be used to sign in.
 * Rows are written by the API's session store for @nestjs/authentication; nothing else writes them.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    /** Absolute expiry: activity never extends a session past it. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Moves forward with activity (at most once a minute), for the idle timeout. */
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }).notNull(),
    /** Two-factor state, unused in v1 (phone OTP is the only factor). */
    mfa: text("mfa"),
    /** User agent and similar, for a future "where you're signed in" page. */
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  },
  (t) => [
    // "Sign out everywhere" and the sessions page read a user's sessions.
    index("sessions_user_id_idx").on(t.userId),
    // Expired rows are deleted by expiry when new sessions are created.
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export type Session = typeof sessions.$inferSelect;
