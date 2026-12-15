import { z } from "zod";
import { IdSchema } from "./common.js";

/** `GET /me` */
export const MeSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  phoneVerified: z.boolean(),
});
export type Me = z.infer<typeof MeSchema>;
