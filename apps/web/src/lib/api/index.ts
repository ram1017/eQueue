import {
  BookingSummarySchema,
  CreateEventRequestSchema,
  CreateEventResponseSchema,
  DiscoverListSchema,
  EventPageSchema,
  JoinQueueRequestSchema,
  HostEventSchema,
  UpdateEventRequestSchema,
  EventListSchema,
  MeSchema,
  MyBookingsResponseSchema,
  NotifyResponseSchema,
  type BookingSummary,
  type BookingTab,
  type CreateEventRequest,
  type DiscoverEvent,
  type EventPage,
  type JoinQueueRequest,
  type HostEvent,
  type UpdateEventRequest,
  type EventSearchQuery,
  type EventSummary,
  type Me,
  type UpdateNotifyEmailRequest,
  UpdateNotifyEmailRequestSchema,
} from "@equeue/contracts";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { ApiRequestError, JoinRefused } from "./errors";
import { buildMockData } from "./mocks/data";
import { selectDiscover, selectEvents } from "./mocks/queries";
import { mockPublicEvents, visitorBookings } from "./mocks/visitor-store";
import { serverGet, serverSend } from "./server";

/**
 * The only way screens get data. Every function is typed by `@equeue/contracts`.
 *
 * Mock data until each slice's endpoint lands: each function then `fetch`es the real endpoint and parses the response
 * with the same schema, so no screen changes. Real so far: `getMe` (F1); `getMyEvents`, `getHostedEvent`, `createEvent`,
 * `updateDraft` (F2); `getEventPage`, `joinQueue`, `getBooking`, `getMyBookings`, `setEventNotify`, `getNotifyEvents`
 * (F3); `startEvent`, `serveNext` and the live tracker stream (F4); the rest of the host console, its live feed and
 * `setNotifyEmail` (F5). Client components use `./browser`.
 */

/**
 * The current time for this request, in epoch milliseconds. Screens take "now" from here
 * instead of calling `Date.now()` in render, so formatting stays a pure function of its inputs.
 * Per-user data is never cached, so like the real API this waits for a request first;
 * that also makes reading the clock legal under cache components.
 */
export async function getRequestTime(): Promise<number> {
  await connection();
  return Date.now();
}

/**
 * `GET /me` from the real API (F1). Memoised per request: the top bar and the greeting both ask.
 * A missing or ended session sends the visitor to sign in (the route guard only checks that a cookie exists).
 */
export const getMe = cache(async (): Promise<Me> => {
  try {
    return MeSchema.parse(await serverGet("/me"));
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    throw error;
  }
});

/** The fixtures with the visitor's live bookings and every public event (hosted ones included). */
function visitorView(now: number) {
  return { ...buildMockData(now), bookings: visitorBookings(now), events: mockPublicEvents(now) };
}

/** `GET /me/bookings?tab=`: upcoming (still in line) or past. A booking made a moment ago shows once it is saved. */
export async function getMyBookings(tab: BookingTab): Promise<BookingSummary[]> {
  return MyBookingsResponseSchema.parse(await serverGet(`/me/bookings?tab=${tab}`));
}

/** `GET /bookings/:id`. `null` when it does not exist (or is not yours). */
export async function getBooking(bookingId: string): Promise<BookingSummary | null> {
  return nullWhenMissing(async () => BookingSummarySchema.parse(await serverGet(`/bookings/${bookingId}`)));
}

/** A 404 as `null`; any other failure is thrown. */
async function nullWhenMissing<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

/**
 * `POST /bookings/:id/leave`. Gives the place up; the booking moves to history as "Left". Server actions only (it
 * sends the session cookie). Throws `ApiRequestError` when refused: 404 not yours, 409 already ended.
 */
export async function leaveBooking(bookingId: string): Promise<BookingSummary> {
  return BookingSummarySchema.parse(await serverSend("POST", `/bookings/${encodeURIComponent(bookingId)}/leave`));
}

/** `GET /events/by-code/:code`: the event page. `null` for unknown codes (and drafts). */
export async function getEventPage(code: string): Promise<EventPage | null> {
  return nullWhenMissing(async () => EventPageSchema.parse(await serverGet(`/events/by-code/${encodeURIComponent(code)}`)));
}

/** A join the rules refuse (queue not open, group too big, already in it). The API answers 404/409/422/429. */
export { JoinRefused };

/** Words for the refusals a visitor can act on; anything else is a real failure. */
const JOIN_REFUSALS: Record<string, string> = {
  EVENT_NOT_FOUND: "This event no longer exists.",
  EVENT_NOT_OPEN: "This queue is not open.",
  ALREADY_IN_QUEUE: "You are already in this queue.",
  RATE_LIMITED: "Too many tries. Wait a little and try again.",
};

/** `POST /events/by-code/:code/bookings`: join an open, live or paused queue. */
export async function joinQueue(code: string, request: JoinQueueRequest): Promise<BookingSummary> {
  const body = JoinQueueRequestSchema.parse(request);
  try {
    return BookingSummarySchema.parse(await serverSend("POST", `/events/by-code/${encodeURIComponent(code)}/bookings`, body));
  } catch (error) {
    if (!(error instanceof ApiRequestError)) throw error;
    // The API words "group too big" with the event's own limit.
    if (error.code === "PARTY_TOO_LARGE") throw new JoinRefused(error.message);
    const words = JOIN_REFUSALS[error.code];
    if (!words) throw error;
    const bookingId = typeof error.body.bookingId === "string" ? error.body.bookingId : null;
    throw new JoinRefused(words, bookingId);
  }
}

/** `PUT` / `DELETE /events/:id/notify`: tell me when this queue opens. Returns the new setting. */
export async function setEventNotify(eventId: string, on: boolean): Promise<boolean> {
  try {
    const res = await serverSend(on ? "PUT" : "DELETE", `/events/${eventId}/notify`);
    return NotifyResponseSchema.parse(res).notify;
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === "NOTIFY_EMAIL_REQUIRED") throw new NotifyEmailRequired();
    throw error;
  }
}

/** Notify me needs an email to send the alert to: the visitor has none yet (a phone account). Ask for one. */
export class NotifyEmailRequired extends Error {}

/** `PUT /me/notify-email`: where alerts are emailed, kept for later ones. */
export async function setNotifyEmail(request: UpdateNotifyEmailRequest): Promise<Me> {
  return MeSchema.parse(await serverSend("PUT", "/me/notify-email", UpdateNotifyEmailRequestSchema.parse(request)));
}

/** `GET /me/notify`: events the visitor is waiting to open. */
export async function getNotifyEvents(): Promise<EventSummary[]> {
  return EventListSchema.parse(await serverGet("/me/notify"));
}

/** `GET /events?q=` */
export async function searchEvents(query: EventSearchQuery = {}): Promise<EventSummary[]> {
  const now = await getRequestTime();
  return EventListSchema.parse(selectEvents(visitorView(now), query));
}

/** `GET /me/events`: the events you host, drafts included, soonest first. */
export async function getMyEvents(): Promise<EventSummary[]> {
  return EventListSchema.parse(await serverGet("/me/events"));
}

/** `GET /events/discover`: trending and nearby events to suggest. TODO(F0): the real endpoint. */
export async function getDiscoverEvents(): Promise<DiscoverEvent[]> {
  const now = await getRequestTime();
  return DiscoverListSchema.parse(selectDiscover(visitorView(now)));
}

/** `GET /me/events/:id`: one event you host, with its queue. `null` when it does not exist (or is not yours). */
export async function getHostedEvent(eventId: string): Promise<HostEvent | null> {
  try {
    return HostEventSchema.parse(await serverGet(`/me/events/${eventId}`));
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

/** `POST /events`: answers with the new event and its code. Server actions only (it sends the session cookie). */
export async function createEvent(request: CreateEventRequest): Promise<EventSummary> {
  return CreateEventResponseSchema.parse(await serverSend("POST", "/events", CreateEventRequestSchema.parse(request)));
}

/** A host action the event's state does not allow (e.g. starting before the queue is open). The API answers 409. */
export class HostActionError extends Error {}

/** `PUT /events/:id`: finish or change a draft. The API answers 409 `NOT_A_DRAFT` for anything else. */
export async function updateDraft(eventId: string, request: UpdateEventRequest): Promise<HostEvent> {
  return HostEventSchema.parse(await serverSend("PUT", `/events/${eventId}`, UpdateEventRequestSchema.parse(request)));
}

/** What the host sees when the API refuses a step (409, or 404 for a party that is gone). */
const HOST_REFUSALS: Record<string, string> = {
  INVALID_TRANSITION: "That step does not fit the event's status now",
  QUEUE_EMPTY: "Nobody is waiting",
  NOBODY_CALLED: "Nobody has been called",
  NOT_IN_QUEUE: "That party is no longer in the queue",
};

/** A host step on the API: a refusal becomes a `HostActionError` with a message for the host. */
async function hostStep(path: string): Promise<HostEvent> {
  try {
    return HostEventSchema.parse(await serverSend("POST", path));
  } catch (error) {
    if (error instanceof ApiRequestError && (error.status === 409 || error.code === "NOT_IN_QUEUE")) {
      throw new HostActionError(HOST_REFUSALS[error.code] ?? error.message);
    }
    throw error;
  }
}

/** `POST /events/:id/open-queue`: a saved event starts taking people (and emails those who asked). */
export async function openEventQueue(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/open-queue`);
}

/** `POST /events/:id/start`: a queued event starts serving. */
export async function startEvent(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/start`);
}

/** `POST /events/:id/next`: the party being served is done, and the first in line is called. */
export async function serveNext(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/next`);
}

/** `POST /events/:id/queue/:bookingId/remove`: take one waiting party out of the line (a no-show). */
export async function removeFromQueue(eventId: string, bookingId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/queue/${bookingId}/remove`);
}

/** `POST /events/:id/no-show`: the party called did not come. */
export async function markNoShow(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/no-show`);
}

/** `POST /events/:id/pause`: stop serving for a while; people can still join. */
export async function pauseEvent(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/pause`);
}

/** `POST /events/:id/resume`: serve again after a pause. */
export async function resumeEvent(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/resume`);
}

/** `POST /events/:id/close`: end the event; everyone still in line ends as left. */
export async function closeEvent(eventId: string): Promise<HostEvent> {
  return hostStep(`/events/${eventId}/close`);
}
