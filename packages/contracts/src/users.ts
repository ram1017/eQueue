import { z } from "zod";
import { IdSchema } from "./common.js";

export const USER_NAME_MAX = 40;

/** What a person is called in queues and greetings. */
export const UserNameSchema = z.string().trim().min(1, "Enter your name").max(USER_NAME_MAX);

/** `GET /me` */
export const MeSchema = z.object({
  id: IdSchema,
  /** `null` until the person types a name: the first sign-in only knows the email. The web then asks for it. */
  name: UserNameSchema.nullable(),
  /** True once the person has proved they own their email with a code. */
  verified: z.boolean(),
  /**
   * Where alerts ("the queue you asked about is open") are emailed: the one set with `PUT /me/notify-email`, else the
   * sign-in email. `null` only for an old phone account (sign-in by phone was removed) that has not set one.
   */
  notifyEmail: z.email().nullable(),
});
export type Me = z.infer<typeof MeSchema>;

/** `PUT /me`: set the name. Answers with the new `Me`. */
export const UpdateMeRequestSchema = z.object({ name: UserNameSchema });
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;

/**
 * `PUT /me/notify-email`: the email for alerts, kept for later ones too. Stored lower case. Not verified with a code:
 * it only ever receives "a queue you asked about is open". Answers with the new `Me`.
 */
/** Spaces around the address and capitals are forgiven: stored trimmed and in lower case. */
export const UpdateNotifyEmailRequestSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254)),
});
export type UpdateNotifyEmailRequest = z.infer<typeof UpdateNotifyEmailRequestSchema>;

/**
 * `GET /me/stats`: the profile's numbers, counted in Postgres. `bookings` every booking you made, `attended` the ones
 * served, `noShows` the ones the host marked absent (leaving yourself is not one), `hosted` your events, drafts excluded.
 */
export const MeStatsSchema = z.object({
  bookings: z.number().int().nonnegative(),
  attended: z.number().int().nonnegative(),
  noShows: z.number().int().nonnegative(),
  hosted: z.number().int().nonnegative(),
});
export type MeStats = z.infer<typeof MeStatsSchema>;
