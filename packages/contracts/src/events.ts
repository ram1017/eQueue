import { z } from "zod";
import { CountSchema, EventCodeSchema, IdSchema, IsoDateTimeSchema } from "./common.js";

export const EventStatusSchema = z.enum(["draft", "scheduled", "open", "paused", "closed"]);
export type EventStatus = z.infer<typeof EventStatusSchema>;

/** An event as shown in lists: search results, "open now" and the host's own events. */
export const EventSummarySchema = z.object({
  id: IdSchema,
  code: EventCodeSchema,
  name: z.string().min(1),
  venue: z.string().min(1),
  startsAt: IsoDateTimeSchema,
  status: EventStatusSchema,
  /** People waiting right now. Live value from Redis, 0 for events that have not started. */
  inQueue: CountSchema,
  /** Estimated wait for someone joining now, in minutes. */
  estWaitMinutes: CountSchema,
  maxGroupSize: z.number().int().positive(),
});
export type EventSummary = z.infer<typeof EventSummarySchema>;

export const EventListSchema = z.array(EventSummarySchema);
export type EventList = z.infer<typeof EventListSchema>;

/** `GET /events?q=` finds events by name, venue or code. An empty query lists open events. */
export const EventSearchQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
});
export type EventSearchQuery = z.infer<typeof EventSearchQuerySchema>;
