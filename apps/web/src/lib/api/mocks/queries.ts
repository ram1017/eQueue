import type { BookingSummary, BookingTab, EventSearchQuery, EventSummary } from "@equeue/contracts";
import { dateKey } from "@/lib/format/time";
import type { MockData } from "./data";

const ACTIVE: ReadonlySet<BookingSummary["status"]> = new Set(["waiting", "called"]);

const byStart = (a: BookingSummary, b: BookingSummary) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt);

/** What `GET /me/bookings?tab=` will answer. */
export function selectBookings(data: MockData, tab: BookingTab, nowMs: number): BookingSummary[] {
  const active = data.bookings.filter((b) => ACTIVE.has(b.status)).sort(byStart);
  switch (tab) {
    case "upcoming":
      return active.filter((b) => dateKey(b.event.startsAt) === dateKey(nowMs));
    case "scheduled":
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
  const joinable = data.events.filter((e) => e.status === "open" || e.status === "scheduled" || e.status === "paused");
  const term = q?.trim().toLowerCase() ?? "";
  if (!term) return joinable.filter((e) => e.status === "open").sort((a, b) => a.estWaitMinutes - b.estWaitMinutes);
  return joinable.filter(
    (e) =>
      e.name.toLowerCase().includes(term) ||
      e.venue.toLowerCase().includes(term) ||
      e.code.toLowerCase().startsWith(term),
  );
}
