import type { BookingSummary, BookingTab, DiscoverEvent, EventSearchQuery, EventSummary } from "@equeue/contracts";
import { acceptsJoins } from "@equeue/domain";
import type { MockData } from "./data";

const ACTIVE: ReadonlySet<BookingSummary["status"]> = new Set(["waiting", "called"]);

const byStart = (a: BookingSummary, b: BookingSummary) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt);

/** What `GET /me/bookings?tab=` will answer. */
export function selectBookings(data: MockData, tab: BookingTab): BookingSummary[] {
  const active = data.bookings.filter((b) => ACTIVE.has(b.status)).sort(byStart);
  switch (tab) {
    case "upcoming":
      return active;
    case "past":
      return data.bookings.filter((b) => !ACTIVE.has(b.status)).sort((a, b) => byStart(b, a));
  }
}

/** What `GET /bookings/:id` will answer. `null` is a 404. */
export function selectBooking(data: MockData, bookingId: string): BookingSummary | null {
  return data.bookings.find((booking) => booking.id === bookingId) ?? null;
}

/**
 * What `GET /events?q=` will answer: events people can still join, matched by
 * name, venue or code. An empty query lists open events, shortest queue first.
 */
export function selectEvents(data: MockData, { q }: EventSearchQuery): EventSummary[] {
  const joinable = data.events.filter((e) => acceptsJoins(e.status) || e.status === "scheduled" || e.status === "paused");
  const term = q?.trim().toLowerCase() ?? "";
  if (!term) return joinable.filter((e) => acceptsJoins(e.status)).sort((a, b) => a.estWaitMinutes - b.estWaitMinutes);
  return joinable.filter(
    (e) =>
      e.name.toLowerCase().includes(term) ||
      e.venue.toLowerCase().includes(term) ||
      e.code.toLowerCase().startsWith(term),
  );
}

/** A live queue this long counts as trending. */
const TRENDING_QUEUE = 15;

/**
 * What `GET /events/discover` will answer: joinable events the user is not already in.
 * Busy live queues are "trending", the rest "nearby" (until the API knows where the user is).
 * Trending first, then soonest first.
 */
export function selectDiscover(data: MockData): DiscoverEvent[] {
  const joined = new Set(data.bookings.filter((b) => ACTIVE.has(b.status)).map((b) => b.event.id));
  return data.events
    .filter((e) => (acceptsJoins(e.status) || e.status === "scheduled") && !joined.has(e.id))
    .map((e): DiscoverEvent => ({ ...e, reason: acceptsJoins(e.status) && e.inQueue >= TRENDING_QUEUE ? "trending" : "nearby" }))
    .sort((a, b) => Number(b.reason === "trending") - Number(a.reason === "trending") || Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
