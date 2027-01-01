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
  // Decides whether the numbers below read as people or as groups (`queueUnit` in `@equeue/domain`).
  maxGroupSize: true,
});
export type BookingEvent = z.infer<typeof BookingEventSchema>;

export const BookingSummarySchema = z.object({
  id: IdSchema,
  status: BookingStatusSchema,
  partySize: z.number().int().positive(),
  joinedAt: IsoDateTimeSchema,
  event: BookingEventSchema,
  /**
   * Bookings ahead of this one: the Redis rank. A group counts once. Known from the moment of joining, which is only possible once the
   * host opened the queue (event `open` or `live`). `null` once the booking is finished.
   */
  ahead: CountSchema.nullable(),
  /** Minutes until your turn. Only while the event is `live` and the pace is known; `null` before the host starts. */
  etaMinutes: CountSchema.nullable(),
  /** Bookings ahead when this one was made. Lets the tracker draw progress. `null` once finished. */
  aheadAtJoin: CountSchema.nullable(),
  /** Latest sensible arrival time, from the live estimate. `null` until there is one. */
  arriveBy: IsoDateTimeSchema.nullable(),
});
export type BookingSummary = z.infer<typeof BookingSummarySchema>;

/**
 * `GET /bookings/:id/live`: Server-Sent Events for the tracker. Every message is an event named `booking` whose data is
 * the booking's `BookingSummary` (JSON): one when the stream opens, then one whenever its numbers change. A `ping`
 * event every 15 s keeps proxies from closing a quiet stream. 404 `BOOKING_NOT_FOUND` before the stream starts.
 */
export const LIVE_BOOKING_EVENT = "booking";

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

/**
 * `POST /bookings/:id/leave`: give your place up (F6). No body. Answers with the `BookingSummary`, now `left`; everyone
 * behind moves up, and the person may join again. Works while waiting or called (then the host calls the next one).
 */

/**
 * Stable error codes of the booking routes: `EVENT_NOT_FOUND` (404, no such code, or a draft), `EVENT_NOT_OPEN` (409,
 * the queue is not open, live or paused), `ALREADY_IN_QUEUE` (409, you have an active booking here; the body carries its
 * `bookingId`), `PARTY_TOO_LARGE` (422, over the event's `maxGroupSize`), `BOOKING_NOT_FOUND` (404, no such booking,
 * or not yours), `BOOKING_NOT_ACTIVE` (409, leaving a booking that is already served, left or ended). Rate limits
 * answer 429 `RATE_LIMITED`.
 */
export const BookingErrorCodeSchema = z.enum([
  "EVENT_NOT_FOUND",
  "EVENT_NOT_OPEN",
  "ALREADY_IN_QUEUE",
  "PARTY_TOO_LARGE",
  "BOOKING_NOT_FOUND",
  "BOOKING_NOT_ACTIVE",
]);
export type BookingErrorCode = z.infer<typeof BookingErrorCodeSchema>;
