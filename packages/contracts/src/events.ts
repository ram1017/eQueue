import { EVENT_STATUSES } from "@equeue/domain";
import { z } from "zod";
import { CountSchema, EventCodeSchema, IdSchema, IsoDateTimeSchema } from "./common.js";

/**
 * draft -> scheduled (host UI: "Saved", queue not open) -> open ("Queued", people can join)
 * -> live (serving) -> closed; paused = live on hold. Transitions live in `@equeue/domain`.
 */
export const EventStatusSchema = z.enum(EVENT_STATUSES);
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
  /** Saved events: when the host plans to open the queue (they still open it by hand). Absent otherwise. */
  queueOpensAt: IsoDateTimeSchema.optional(),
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

/** `publish` makes the event real (queue open now, or saved for later); `draft` keeps it unfinished and hidden. */
export const CreateEventIntentSchema = z.enum(["publish", "draft"]);
export type CreateEventIntent = z.infer<typeof CreateEventIntentSchema>;

/** Open the queue as soon as the event is created, or at a planned time (the host opens it by hand). */
export const QueueOpensSchema = z.enum(["now", "scheduled"]);
export type QueueOpens = z.infer<typeof QueueOpensSchema>;

/**
 * `POST /events`. The start time must be in the future; the API checks that against its own clock.
 * `startsAt` is when the event itself starts (serving); `queueOpensAt` is when people may start joining.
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
  queueOpens: QueueOpensSchema,
  /** Required when `queueOpens` is "scheduled": not after `startsAt`. */
  queueOpensAt: IsoDateTimeSchema.optional(),
  })
  .refine((event) => (event.lat === undefined) === (event.lng === undefined), {
    message: "Send both lat and lng, or neither",
    path: ["lat"],
  })
  .refine((event) => event.queueOpens === "now" || event.queueOpensAt !== undefined, {
    message: "Give the time the queue opens",
    path: ["queueOpensAt"],
  })
  .refine(
    (event) => event.queueOpensAt === undefined || Date.parse(event.queueOpensAt) <= Date.parse(event.startsAt),
    { message: "The queue must open before the event starts", path: ["queueOpensAt"] },
  );
export type CreateEventRequest = z.infer<typeof CreateEventRequestSchema>;

/** `PUT /events/:id`: finish or change a draft. Same rules as creating. */
export const UpdateEventRequestSchema = CreateEventRequestSchema;
export type UpdateEventRequest = z.infer<typeof UpdateEventRequestSchema>;

/** `POST /events` answers with the new event, code included. */
export const CreateEventResponseSchema = EventSummarySchema;
export type CreateEventResponse = z.infer<typeof CreateEventResponseSchema>;

/** One party in the host's view of the queue. `position` 1 is next up. */
export const HostQueueEntrySchema = z.object({
  bookingId: IdSchema,
  position: z.number().int().positive(),
  name: z.string().min(1),
  partySize: z.number().int().positive(),
  joinedAt: IsoDateTimeSchema,
});
export type HostQueueEntry = z.infer<typeof HostQueueEntrySchema>;

/** The party the host called and is serving now ("Your turn" on their phone). */
export const HostServingSchema = HostQueueEntrySchema.omit({ position: true }).extend({ calledAt: IsoDateTimeSchema });
export type HostServing = z.infer<typeof HostServingSchema>;

/**
 * `GET /me/events/:id`: everything the host sees for one event: the form's details and, once the queue is open, the queue.
 * Host actions: `POST /events/:id/open-queue`, `POST /events/:id/start` (open → live), `POST /events/:id/next` (the
 * party being served is done, the first in line is called), `POST /events/:id/queue/:bookingId/remove`. Each answers
 * with this shape. Refused steps: 409 `INVALID_TRANSITION` (wrong status), 409 `QUEUE_EMPTY` (Next with nobody to serve).
 */
export const HostEventSchema = EventSummarySchema.extend({
  lat: z.number().optional(),
  lng: z.number().optional(),
  description: z.string().optional(),
  minPerPerson: z.number().int().positive().optional(),
  /** The waiting line, next up first (the party being served is not in it). */
  queue: z.array(HostQueueEntrySchema),
  /** While live: the party called by the last Next, or null. Absent before the event goes live. */
  nowServing: HostServingSchema.nullable().optional(),
});
export type HostEvent = z.infer<typeof HostEventSchema>;

/**
 * `GET /events/by-code/:code`: the public event page for the signed-in visitor. Drafts are never returned.
 * Joining is possible only while `open` or `live`. While `scheduled`, the visitor can ask to be notified when the
 * queue opens: `PUT /events/:id/notify` / `DELETE /events/:id/notify`; `GET /me/notify` lists those events.
 */
export const EventPageSchema = EventSummarySchema.extend({
  description: z.string().optional(),
  /** The visitor asked to hear when this queue opens. */
  notify: z.boolean(),
  /** The visitor's active booking in this queue, if they already joined. */
  myBookingId: IdSchema.nullable(),
});
export type EventPage = z.infer<typeof EventPageSchema>;

/**
 * Stable error codes of the event routes: `STARTS_IN_PAST` (400, start time not in the future by the API clock),
 * `EVENT_NOT_FOUND` (404, no such event or not yours), `NOT_A_DRAFT` (409, only drafts can be edited).
 */
export const EventErrorCodeSchema = z.enum([
  "STARTS_IN_PAST",
  "EVENT_NOT_FOUND",
  "NOT_A_DRAFT",
  "NOTIFY_NOT_ALLOWED",
  "INVALID_TRANSITION",
  "QUEUE_EMPTY",
]);
export type EventErrorCode = z.infer<typeof EventErrorCodeSchema>;

/**
 * `PUT` / `DELETE /events/:id/notify` answer with the visitor's setting after the change. Turning it on is allowed only
 * while the event is saved (`scheduled`): otherwise 409 `NOTIFY_NOT_ALLOWED`. Turning it off always works.
 */
export const NotifyResponseSchema = z.object({ notify: z.boolean() });
export type NotifyResponse = z.infer<typeof NotifyResponseSchema>;
