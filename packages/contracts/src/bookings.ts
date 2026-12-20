import { BOOKING_STATUSES } from "@equeue/domain";
import { z } from "zod";
import { CountSchema, IdSchema, IsoDateTimeSchema } from "./common.js";
import { EventSummarySchema } from "./events.js";

/** Matches the `bookings.status` column. Transitions live in `@equeue/domain` (`booking-lifecycle.ts`). */
export const BookingStatusSchema = z.enum(BOOKING_STATUSES);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

/** Booking lists: `upcoming` is every active booking, `past` every finished one. */
export const BookingTabSchema = z.enum(["upcoming", "past"]);
export type BookingTab = z.infer<typeof BookingTabSchema>;

/** The part of an event a booking card needs. */
export const BookingEventSchema = EventSummarySchema.pick({
  id: true,
  code: true,
  name: true,
  venue: true,
  startsAt: true,
  status: true,
});
export type BookingEvent = z.infer<typeof BookingEventSchema>;

export const BookingSummarySchema = z.object({
  id: IdSchema,
  status: BookingStatusSchema,
  partySize: z.number().int().positive(),
  joinedAt: IsoDateTimeSchema,
  event: BookingEventSchema,
  /**
   * People ahead of this booking: the Redis rank. Known from the moment of joining, which is only possible once the
   * host opened the queue (event `open` or `live`). `null` once the booking is finished.
   */
  ahead: CountSchema.nullable(),
  /** Minutes until your turn. Only while the event is `live` and the pace is known; `null` before the host starts. */
  etaMinutes: CountSchema.nullable(),
  /** People ahead when this booking was made. Lets the tracker draw progress. `null` once finished. */
  aheadAtJoin: CountSchema.nullable(),
  /** Latest sensible arrival time, from the live estimate. `null` until there is one. */
  arriveBy: IsoDateTimeSchema.nullable(),
});
export type BookingSummary = z.infer<typeof BookingSummarySchema>;

/** `GET /me/bookings?tab=` */
export const MyBookingsQuerySchema = z.object({ tab: BookingTabSchema });
export type MyBookingsQuery = z.infer<typeof MyBookingsQuerySchema>;

export const MyBookingsResponseSchema = z.array(BookingSummarySchema);
export type MyBookingsResponse = z.infer<typeof MyBookingsResponseSchema>;

/**
 * `POST /events/by-code/:code/bookings`: join an open, live or paused queue. Answers with the new `BookingSummary`.
 * By code, not id: the API finds the event in the `event:{code}` cache, the same key the event page reads.
 */
export const JoinQueueRequestSchema = z.object({ partySize: z.number().int().positive() });
export type JoinQueueRequest = z.infer<typeof JoinQueueRequestSchema>;
