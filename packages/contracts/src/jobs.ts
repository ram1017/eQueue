import { z } from "zod";
import { IdSchema, IsoDateTimeSchema } from "./common.js";

/**
 * Background jobs the API sends to SQS and `apps/worker` handles. One queue per job type; the body is JSON of the schema.
 */

/**
 * Queue `persist-booking`: save a booking the Lua join script accepted. The API sends it only after the script
 * succeeds, so `seq` (the place in line) is known. The worker inserts with this exact `bookingId`, so a repeated
 * delivery does nothing.
 */
export const PersistBookingJobSchema = z.object({
  bookingId: IdSchema,
  eventId: IdSchema,
  userId: IdSchema,
  partySize: z.number().int().positive(),
  seq: z.number().int().positive(),
  joinedAt: IsoDateTimeSchema,
});
export type PersistBookingJob = z.infer<typeof PersistBookingJobSchema>;
