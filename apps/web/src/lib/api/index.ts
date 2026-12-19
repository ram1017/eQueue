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
} from "@equeue/contracts";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { displayName } from "@/lib/format/person";
import { ApiRequestError } from "./errors";
import { buildMockData } from "./mocks/data";
import { advanceMockEvent, removeFromMockQueue, serveNextMock } from "./mocks/store";
import { selectBooking, selectBookings, selectDiscover, selectEvents } from "./mocks/queries";
import {
  JoinRefused,
  eventPageByCode,
  joinMockQueue,
  leaveMockQueue,
  mockNotifyEvents,
  mockPublicEvents,
  setMockNotify,
  visitorBookings,
} from "./mocks/visitor-store";
import { serverGet, serverSend } from "./server";

/**
 * The only way screens get data. Every function is typed by `@equeue/contracts`.
 *
 * Mock data until each slice's endpoint lands: each function then `fetch`es the real endpoint and parses the response
 * with the same schema, so no screen changes. Real so far: `getMe` (F1); `getMyEvents`, `getHostedEvent`, `createEvent`,
 * `updateDraft` (F2). Client components use `./browser`.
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

/** `GET /me/bookings?tab=` */
export async function getMyBookings(tab: BookingTab): Promise<BookingSummary[]> {
  const now = await getRequestTime();
  return MyBookingsResponseSchema.parse(selectBookings(visitorView(now), tab));
}

/** `GET /bookings/:id`. `null` when it does not exist (or is not yours). */
export async function getBooking(bookingId: string): Promise<BookingSummary | null> {
  const now = await getRequestTime();
  const booking = selectBooking(visitorView(now), bookingId);
  return booking && BookingSummarySchema.parse(booking);
}

/** `POST /bookings/:id/leave`. Gives the place up; the booking moves to history as "Left". TODO(F6). */
export async function leaveBooking(bookingId: string): Promise<void> {
  if (!leaveMockQueue(await getRequestTime(), bookingId)) throw new Error("No active booking to leave");
}

/** `GET /events/by-code/:code`: the event page. `null` for unknown codes (and drafts). TODO(F3). */
export async function getEventPage(code: string): Promise<EventPage | null> {
  const page = eventPageByCode(await getRequestTime(), code);
  return page && EventPageSchema.parse(page);
}

/** A join the rules refuse (queue not open, group too big, already in it, too many queues). The API answers 409/422. */
export { JoinRefused };

/** `POST /events/:id/bookings`: join an open or live queue. TODO(F3). */
export async function joinQueue(eventId: string, request: JoinQueueRequest): Promise<BookingSummary> {
  const now = await getRequestTime();
  const { partySize } = JoinQueueRequestSchema.parse(request);
  const me = await getMe();
  return BookingSummarySchema.parse(joinMockQueue(now, eventId, partySize, { name: displayName(me.name) }));
}

/** `PUT` / `DELETE /events/:id/notify`: tell me when this queue opens. Returns the new setting. TODO(F3). */
export async function setEventNotify(eventId: string, on: boolean): Promise<boolean> {
  return setMockNotify(await getRequestTime(), eventId, on);
}

/** `GET /me/notify`: events the visitor is waiting to open. TODO(F3). */
export async function getNotifyEvents(): Promise<EventSummary[]> {
  return EventListSchema.parse(mockNotifyEvents(await getRequestTime()));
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

function hostResult(event: HostEvent | null, message: string): HostEvent {
  if (!event) throw new HostActionError(message);
  return HostEventSchema.parse(event);
}

/** `PUT /events/:id`: finish or change a draft. The API answers 409 `NOT_A_DRAFT` for anything else. */
export async function updateDraft(eventId: string, request: UpdateEventRequest): Promise<HostEvent> {
  return HostEventSchema.parse(await serverSend("PUT", `/events/${eventId}`, UpdateEventRequestSchema.parse(request)));
}

/** `POST /events/:id/open-queue`: a saved event starts taking people. TODO(F5). */
export async function openEventQueue(eventId: string): Promise<HostEvent> {
  return hostResult(advanceMockEvent(await getRequestTime(), eventId, "openQueue"), "This queue cannot be opened now");
}

/** `POST /events/:id/start`: a queued event starts serving. TODO(F5). */
export async function startEvent(eventId: string): Promise<HostEvent> {
  return hostResult(advanceMockEvent(await getRequestTime(), eventId, "start"), "This event cannot be started now");
}

/** `POST /events/:id/next`: the first party has been served. TODO(F5). */
export async function serveNext(eventId: string): Promise<HostEvent> {
  return hostResult(serveNextMock(await getRequestTime(), eventId), "Nobody to serve");
}

/** `POST /events/:id/queue/:bookingId/remove`: take one party out of the line. TODO(F5). */
export async function removeFromQueue(eventId: string, bookingId: string): Promise<HostEvent> {
  return hostResult(removeFromMockQueue(await getRequestTime(), eventId, bookingId), "That party is no longer in the queue");
}
