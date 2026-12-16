import {
  BookingSummarySchema,
  CreateEventRequestSchema,
  CreateEventResponseSchema,
  DiscoverListSchema,
  HostEventSchema,
  UpdateEventRequestSchema,
  EventListSchema,
  MeSchema,
  MyBookingsResponseSchema,
  type BookingSummary,
  type BookingTab,
  type CreateEventRequest,
  type DiscoverEvent,
  type HostEvent,
  type UpdateEventRequest,
  type EventSearchQuery,
  type EventSummary,
  type Me,
} from "@equeue/contracts";
import { connection } from "next/server";
import { cache } from "react";
import { buildMockData } from "./mocks/data";
import {
  advanceMockEvent,
  createMockEvent,
  mockHostedEvent,
  mockHostedEvents,
  removeFromMockQueue,
  serveNextMock,
  updateMockDraft,
} from "./mocks/store";
import { selectBooking, selectBookings, selectDiscover, selectEvents } from "./mocks/queries";

/**
 * The only way screens get data. Every function is typed by `@equeue/contracts`.
 *
 * Mock-only until the API exists (TODO(F0)): each function will `fetch` the real endpoint and
 * parse the response with the same schema, so no screen changes when that happens.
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

/** `GET /me`. Memoised per request: the top bar and the greeting both ask. */
export const getMe = cache(async (): Promise<Me> => {
  const { me } = buildMockData(await getRequestTime());
  return MeSchema.parse(me);
});

/** `GET /me/bookings?tab=` */
export async function getMyBookings(tab: BookingTab): Promise<BookingSummary[]> {
  const now = await getRequestTime();
  return MyBookingsResponseSchema.parse(selectBookings(buildMockData(now), tab));
}

/** `GET /bookings/:id`. `null` when it does not exist (or is not yours). */
export async function getBooking(bookingId: string): Promise<BookingSummary | null> {
  const now = await getRequestTime();
  const booking = selectBooking(buildMockData(now), bookingId);
  return booking && BookingSummarySchema.parse(booking);
}

/**
 * `POST /bookings/:id/leave`. A no-op while the data is mocked: nothing persists, so the booking
 * reappears on the next load. TODO(F6): call the real endpoint.
 */
export async function leaveBooking(bookingId: string): Promise<void> {
  void bookingId;
  await getRequestTime();
}

/** `GET /events?q=` */
export async function searchEvents(query: EventSearchQuery = {}): Promise<EventSummary[]> {
  const now = await getRequestTime();
  return EventListSchema.parse(selectEvents(buildMockData(now), query));
}

/** `GET /me/events` */
export async function getMyEvents(): Promise<EventSummary[]> {
  return EventListSchema.parse(mockHostedEvents(await getRequestTime()));
}

/** `GET /events/discover`: trending and nearby events to suggest. TODO(F0): the real endpoint. */
export async function getDiscoverEvents(): Promise<DiscoverEvent[]> {
  const now = await getRequestTime();
  return DiscoverListSchema.parse(selectDiscover(buildMockData(now)));
}

/** `GET /me/events/:id`: one event you host, with its queue. `null` when it does not exist (or is not yours). */
export async function getHostedEvent(eventId: string): Promise<HostEvent | null> {
  const event = mockHostedEvent(await getRequestTime(), eventId);
  return event && HostEventSchema.parse(event);
}

/** `POST /events`. Mocked: kept in memory until the dev server restarts. TODO(F2): call the real endpoint. */
export async function createEvent(request: CreateEventRequest): Promise<EventSummary> {
  const now = await getRequestTime();
  return CreateEventResponseSchema.parse(createMockEvent(now, CreateEventRequestSchema.parse(request)));
}

/** A host action the event's state does not allow (e.g. starting before the queue is open). The API answers 409. */
export class HostActionError extends Error {}

function hostResult(event: HostEvent | null, message: string): HostEvent {
  if (!event) throw new HostActionError(message);
  return HostEventSchema.parse(event);
}

/** `PUT /events/:id`: finish or change a draft. TODO(F2). */
export async function updateDraft(eventId: string, request: UpdateEventRequest): Promise<HostEvent> {
  const now = await getRequestTime();
  return hostResult(updateMockDraft(now, eventId, UpdateEventRequestSchema.parse(request)), "Only drafts can be edited");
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
