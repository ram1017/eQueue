import {
  EventListSchema,
  MeSchema,
  MyBookingsResponseSchema,
  type BookingSummary,
  type BookingTab,
  type EventSearchQuery,
  type EventSummary,
  type Me,
} from "@equeue/contracts";
import { connection } from "next/server";
import { cache } from "react";
import { buildMockData } from "./mocks/data";
import { selectBookings, selectEvents } from "./mocks/queries";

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
  return MyBookingsResponseSchema.parse(selectBookings(buildMockData(now), tab, now));
}

/** `GET /events?q=` */
export async function searchEvents(query: EventSearchQuery = {}): Promise<EventSummary[]> {
  const now = await getRequestTime();
  return EventListSchema.parse(selectEvents(buildMockData(now), query));
}

/** `GET /me/events` */
export async function getMyEvents(): Promise<EventSummary[]> {
  const { hostedEvents } = buildMockData(await getRequestTime());
  return EventListSchema.parse(hostedEvents);
}
