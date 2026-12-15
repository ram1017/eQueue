import { z } from "zod";
import { CountSchema, IdSchema, IsoDateTimeSchema } from "./common.js";
import { EventSummarySchema } from "./events.js";

/** Matches the `bookings.status` column. */
export const BookingStatusSchema = z.enum(["waiting", "called", "served", "no_show", "left"]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

/** Home tabs backed by bookings. `scheduled` lists every active booking, `upcoming` today's. */
export const BookingTabSchema = z.enum(["upcoming", "scheduled", "past"]);
export type BookingTab = z.infer<typeof BookingTabSchema>;

/** The part of an event a booking card needs. */
export const BookingEventSchema = EventSummarySchema.pick({
  id: true,
  code: true,
  name: true,
  venue: true,
  startsAt: true,
});
export type BookingEvent = z.infer<typeof BookingEventSchema>;

export const BookingSummarySchema = z.object({
  id: IdSchema,
  status: BookingStatusSchema,
  partySize: z.number().int().positive(),
  joinedAt: IsoDateTimeSchema,
  event: BookingEventSchema,
  /** People ahead of this booking: the live Redis rank. `null` when the queue has not started or the booking is finished. */
  ahead: CountSchema.nullable(),
  etaMinutes: CountSchema.nullable(),
  /** People ahead when this booking was made. Lets the tracker draw progress. `null` when there was no live queue yet. */
  aheadAtJoin: CountSchema.nullable(),
  /** While the queue has not started: people who booked before you. `null` once it is live or when unknown. */
  bookedAhead: CountSchema.nullable(),
  /** Latest sensible arrival time, from the estimate. */
  arriveBy: IsoDateTimeSchema.nullable(),
  reminder: z.boolean(),
});
export type BookingSummary = z.infer<typeof BookingSummarySchema>;

/** `GET /me/bookings?tab=` */
export const MyBookingsQuerySchema = z.object({ tab: BookingTabSchema });
export type MyBookingsQuery = z.infer<typeof MyBookingsQuerySchema>;

export const MyBookingsResponseSchema = z.array(BookingSummarySchema);
export type MyBookingsResponse = z.infer<typeof MyBookingsResponseSchema>;
