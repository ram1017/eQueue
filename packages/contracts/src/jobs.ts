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

/** Booking statuses a job can move a booking to (`waiting` is where every booking starts, from `persist-booking`). */
export const BookingStatusChangeSchema = z.enum(["called", "served", "no_show", "left"]);

/**
 * Queue `booking-status`: a booking changed status in Redis (host pressed Next, …); the worker writes it to Postgres.
 * Jobs can arrive out of order or twice: the worker only moves a booking forward and ignores the rest.
 */
export const BookingStatusJobSchema = z.object({
  bookingId: IdSchema,
  status: BookingStatusChangeSchema,
  at: IsoDateTimeSchema,
});
export type BookingStatusJob = z.infer<typeof BookingStatusJobSchema>;

/**
 * Queue `event-closed`: the host closed the event. Redis has already emptied the line; the worker ends every booking
 * still `waiting` or `called` as `left` and drops the event's Notify me rows. Repeating it does nothing more.
 */
export const EventClosedJobSchema = z.object({ eventId: IdSchema, at: IsoDateTimeSchema });
export type EventClosedJob = z.infer<typeof EventClosedJobSchema>;

/**
 * Queue `notify-queue-open`: the host opened the queue. The worker emails everyone who tapped Notify me and has an
 * email, marking each row as notified, so a repeated or retried job never emails anyone twice.
 */
export const NotifyQueueOpenJobSchema = z.object({ eventId: IdSchema });
export type NotifyQueueOpenJob = z.infer<typeof NotifyQueueOpenJobSchema>;
