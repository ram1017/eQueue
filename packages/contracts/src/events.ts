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
  /**
   * People in the queue right now, every member of each group counted: everyone waiting plus the group being served.
   * Live value from Redis, 0 until the queue opens.
   */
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

/**
 * Why an event is suggested to someone who has not joined it (rules: `discoverReason` in @equeue/domain): `nearby`
 * (a pin within 10 km of the location sent), `trending` (a long joinable queue), `soon` (a saved event opening within
 * 48 hours).
 */
export const DiscoverReasonSchema = z.enum(["trending", "nearby", "soon"]);
export type DiscoverReason = z.infer<typeof DiscoverReasonSchema>;

/** `GET /events/discover`: events worth joining, for the home screen's discovery section. */
export const DiscoverEventSchema = EventSummarySchema.extend({
  reason: DiscoverReasonSchema,
  /** Straight-line km from the location sent; only for `nearby`. */
  distanceKm: z.number().nonnegative().optional(),
});
export type DiscoverEvent = z.infer<typeof DiscoverEventSchema>;

export const DiscoverListSchema = z.array(DiscoverEventSchema);
export type DiscoverList = z.infer<typeof DiscoverListSchema>;

/**
 * `GET /events/discover?lat=&lng=`. The location is optional (sent only after the person taps "near me", rounded to
 * about 1 km by the web) and never stored; both or neither. Without it there are no `nearby` suggestions.
 */
export const DiscoverQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((query) => (query.lat === undefined) === (query.lng === undefined), { message: "Send lat and lng together" });
export type DiscoverQuery = z.infer<typeof DiscoverQuerySchema>;

/**
 * `GET /events?q=` finds events by name or venue (contains, any case) or code (starts with). Only events people can
 * see: saved, open, live or paused. An empty query lists the open ones, shortest wait first. At most 30.
 */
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
  /**
   * People per booking: the host decides, so there is no product limit. `max` only catches a slip of the finger (and
   * keeps the number inside what Postgres and dates can hold).
   */
  maxPartySize: { min: 1, max: 1_000_000, default: 1 },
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
export const HostServingSchema = HostQueueEntrySchema.omit({ position: true }).extend({
  calledAt: IsoDateTimeSchema,
  /** The people of this party the host has let in, by number: 1 to `partySize`, in the order they came. */
  admitted: z.array(z.number().int().positive()),
});
export type HostServing = z.infer<typeof HostServingSchema>;

/** `POST /events/:id/queue/:bookingId/admit`: one person of the party being served is in (or not, to undo a wrong tap). */
export const AdmitPersonRequestSchema = z.object({
  /** Which person: 1 to the party's size. */
  person: z.number().int().positive(),
  admitted: z.boolean(),
});
export type AdmitPersonRequest = z.infer<typeof AdmitPersonRequestSchema>;

/**
 * `GET /me/events/:id`: everything the host sees for one event: the form's details and, once the queue is open, the queue.
 * Host actions (rules in @equeue/domain `event-lifecycle.ts` and `booking-lifecycle.ts`), each answering with this shape:
 * - `POST /events/:id/open-queue` (scheduled → open; emails everyone who tapped Notify me)
 * - `POST /events/:id/start` (open → live), `POST /events/:id/pause` (live → paused), `POST /events/:id/resume`
 *   (paused → live), `POST /events/:id/close` (any published status → closed; everyone still in line ends as `left`)
 * - `POST /events/:id/next` (live only: the party being served is done, the first in line is called)
 * - `POST /events/:id/no-show` (live only: the party called did not come)
 * - `POST /events/:id/queue/:bookingId/admit` (live only: tick one person of the party being served; everyone behind has
 *   one person less ahead. At Next the ticked ones count as served and the rest as no-shows; with no ticks, all served)
 * - `POST /events/:id/queue/:bookingId/remove` (open, live or paused: take a waiting party out, as a no-show)
 * Refused: 409 `INVALID_TRANSITION` (wrong status), 409 `QUEUE_EMPTY` (Next with nobody to serve), 409 `NOBODY_CALLED`
 * (No-show with nobody called, or Admit for a party that is not being served), 409 `ALREADY_ADMITTED` (No-show after
 * someone of the party was let in), 404 `NOT_IN_QUEUE` (Remove for a party that is not waiting any more, or
 * Admit for a person the party does not have).
 * `GET /me/events/:id/live`: Server-Sent Events, a `HOST_EVENT_LIVE` event (this shape) now and on every change; it
 * ends once the event is closed.
 */
export const HostEventSchema = EventSummarySchema.extend({
  lat: z.number().optional(),
  lng: z.number().optional(),
  description: z.string().optional(),
  minPerPerson: z.number().int().positive().optional(),
  /** The waiting line, next up first (the party being served is not in it). */
  queue: z.array(HostQueueEntrySchema),
  /** While live or paused: the party called by the last Next, or null. Absent before the event goes live. */
  nowServing: HostServingSchema.nullable().optional(),
  /** People served and no-shows so far (Redis counters; 0 before the start). */
  served: CountSchema,
  noShows: CountSchema,
  /** Minutes per person the waits use now: learned from serves, the host's figure until then. `null` when unknown. */
  paceMinutes: z.number().nonnegative().nullable(),
});
export type HostEvent = z.infer<typeof HostEventSchema>;

/** Name of the SSE event on `GET /me/events/:id/live`. */
export const HOST_EVENT_LIVE = "event";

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
  "NOBODY_CALLED",
  "ALREADY_ADMITTED",
  "NOT_IN_QUEUE",
  "NOTIFY_EMAIL_REQUIRED",
]);
export type EventErrorCode = z.infer<typeof EventErrorCodeSchema>;

/**
 * `PUT` / `DELETE /events/:id/notify` answer with the visitor's setting after the change. Turning it on is allowed only
 * while the event is saved (`scheduled`): otherwise 409 `NOTIFY_NOT_ALLOWED`; and only once the person has an email
 * to be told at (`Me.notifyEmail`, set with `PUT /me/notify-email`): otherwise 409 `NOTIFY_EMAIL_REQUIRED`. Turning it
 * off always works. When the host opens the queue, everyone who asked gets one email.
 */
export const NotifyResponseSchema = z.object({ notify: z.boolean() });
export type NotifyResponse = z.infer<typeof NotifyResponseSchema>;
