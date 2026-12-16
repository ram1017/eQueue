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

/** Why an event is suggested to someone who has not joined it. */
export const DiscoverReasonSchema = z.enum(["trending", "nearby"]);
export type DiscoverReason = z.infer<typeof DiscoverReasonSchema>;

/** `GET /events/discover`: events worth joining, for the home screen's discovery section. */
export const DiscoverEventSchema = EventSummarySchema.extend({ reason: DiscoverReasonSchema });
export type DiscoverEvent = z.infer<typeof DiscoverEventSchema>;

export const DiscoverListSchema = z.array(DiscoverEventSchema);
export type DiscoverList = z.infer<typeof DiscoverListSchema>;

/** `GET /events?q=` finds events by name, venue or code. An empty query lists open events. */
export const EventSearchQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
});
export type EventSearchQuery = z.infer<typeof EventSearchQuerySchema>;

/** Limits for a new event. The form and the API check the same numbers. */
export const EVENT_LIMITS = {
  nameMin: 3,
  nameMax: 60,
  placeMax: 80,
  descriptionMax: 500,
  minPerPerson: { min: 1, max: 120, default: 3 },
  maxPartySize: { min: 1, max: 10, default: 4 },
} as const;

/** `publish` opens bookings at the start time; `draft` keeps the event hidden. */
export const CreateEventIntentSchema = z.enum(["publish", "draft"]);
export type CreateEventIntent = z.infer<typeof CreateEventIntentSchema>;

/**
 * `POST /events`. The start time must be in the future; the API checks that against its own clock.
 * `place` is what the host typed and is always the place. The pin (`lat`/`lng`) only helps: optional,
 * but both or neither. When saving, the API may match the pin to a known place; otherwise it stores the point as given.
 */
export const CreateEventRequestSchema = z
  .object({
  name: z.string().trim().min(EVENT_LIMITS.nameMin).max(EVENT_LIMITS.nameMax),
  startsAt: IsoDateTimeSchema,
  place: z.string().trim().min(1).max(EVENT_LIMITS.placeMax),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  /** Optional: queues are not always predictable. Without it, waits are estimated only once people are being served. */
  minPerPerson: z.number().int().min(EVENT_LIMITS.minPerPerson.min).max(EVENT_LIMITS.minPerPerson.max).optional(),
  maxPartySize: z.number().int().min(EVENT_LIMITS.maxPartySize.min).max(EVENT_LIMITS.maxPartySize.max),
  description: z.string().trim().max(EVENT_LIMITS.descriptionMax).optional(),
  intent: CreateEventIntentSchema,
  })
  .refine((event) => (event.lat === undefined) === (event.lng === undefined), {
    message: "Send both lat and lng, or neither",
    path: ["lat"],
  });
export type CreateEventRequest = z.infer<typeof CreateEventRequestSchema>;

/** `POST /events` answers with the new event, code included. */
export const CreateEventResponseSchema = EventSummarySchema;
export type CreateEventResponse = z.infer<typeof CreateEventResponseSchema>;
