import { z } from "zod";
import { IdSchema } from "./common.js";

export const USER_NAME_MAX = 40;

/** What a person is called in queues and greetings. */
export const UserNameSchema = z.string().trim().min(1, "Enter your name").max(USER_NAME_MAX);

/** `GET /me` */
export const MeSchema = z.object({
  id: IdSchema,
  /** `null` until the person types a name: the first sign-in only knows the phone or email. The web then asks for it. */
  name: UserNameSchema.nullable(),
  /** True once the person has proved they own their phone or email with a code. */
  verified: z.boolean(),
});
export type Me = z.infer<typeof MeSchema>;

/** `PUT /me`: set the name. Answers with the new `Me`. */
export const UpdateMeRequestSchema = z.object({ name: UserNameSchema });
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;
