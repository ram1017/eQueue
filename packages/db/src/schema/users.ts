import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { userRole } from "./enums.js";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Null until the person types a name: the first OTP sign-in only knows the phone. */
  name: text("name"),
  /** E.164, normalised by the API before it gets here. The phone is the identity. */
  phone: text("phone").notNull().unique(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  role: userRole("role").notNull().default("customer"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
