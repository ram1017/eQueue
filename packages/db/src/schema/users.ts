import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { userRole } from "./enums.js";

/**
 * A person signs in with an email (UNIQUE: two sign-ins with the same new address cannot create two users). Sign-in by
 * phone was removed on 2026-12-28; `phone` stays for old phone-only rows until a later migration drops it.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null until the person types a name: the first OTP sign-in only knows the email. */
    name: text("name"),
    /** Old phone-only accounts only (E.164). Nothing writes it any more. */
    phone: text("phone").unique(),
    /** Lower-cased by the API. Null only for an old phone-only account. */
    email: text("email").unique(),
    /**
     * Where alerts are emailed, given by the person (`PUT /me/notify-email`); lower case. Null: alerts go to `email`,
     * or nowhere for an old phone-only account. Not a sign-in contact, so not unique.
     */
    notifyEmail: text("notify_email"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    role: userRole("role").notNull().default("customer"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("users_contact_present", sql`${table.phone} IS NOT NULL OR ${table.email} IS NOT NULL`),
    // Lower case only, so "Asha@x.com" and "asha@x.com" can never be two accounts.
    check("users_email_lower", sql`${table.email} = lower(${table.email})`),
    check("users_notify_email_lower", sql`${table.notifyEmail} = lower(${table.notifyEmail})`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
