import { EventSummarySchema, type BookingSummary, type EventPage, type EventSummary } from "@equeue/contracts";
import { acceptsJoins, acceptsNotify } from "@equeue/domain";
import { buildMockData } from "./data";
import { addToMockQueue, dropFromMockQueue, mockHostedEvent, mockHostedEvents, mockQueueOutcome } from "./store";

/**
 * The signed-in visitor's bookings and "notify me" list while the API is mocked. Seeded from the fixtures on first use.
 * Bookings in events the user also hosts (the host store) follow that queue: serve, remove and start show up here.
 * TODO(F3, F6): `POST /events/:id/bookings`, `POST /bookings/:id/leave`, `PUT|DELETE /events/:id/notify`.
 */
let state: { bookings: BookingSummary[]; notify: Set<string> } | null = null;

/** Active bookings a person may hold at once (architecture: booking limits). */
export const MAX_ACTIVE_BOOKINGS = 3;

function store(nowMs: number) {
  if (!state) {
    const data = buildMockData(nowMs);
    state = { bookings: data.bookings, notify: new Set(data.notify) };
  }
  return state;
}

export function resetVisitorStore(): void {
  state = null;
}

const isActive = (booking: BookingSummary) => booking.status === "waiting" || booking.status === "called";

/** Every event a visitor can see: the public list, with the host store's newer copy (and its new events) on top. Never drafts. */
export function mockPublicEvents(nowMs: number): EventSummary[] {
  // parse = the public shape only: the host's queue and private fields never leak to visitors
  const hosted = mockHostedEvents(nowMs)
    .filter((event) => event.status !== "draft")
    .map((event) => EventSummarySchema.parse(event));
  const hostedIds = new Set(hosted.map((event) => event.id));
  return [...hosted, ...buildMockData(nowMs).events.filter((event) => !hostedIds.has(event.id))];
}

/** A booking as it stands now: in a hosted queue, its place, status and wait come from that queue. */
function current(nowMs: number, booking: BookingSummary): BookingSummary {
  const event = mockHostedEvent(nowMs, booking.event.id);
  if (!event || !isActive(booking)) return booking;
  const entry = event.queue.find((row) => row.bookingId === booking.id);
  const withEvent = { ...booking, event: { ...booking.event, status: event.status } };
  if (!entry) {
    const outcome = mockQueueOutcome(booking.id);
    return outcome ? { ...withEvent, status: outcome, ahead: null, etaMinutes: null, arriveBy: null } : withEvent;
  }
  const ahead = entry.position - 1;
  const live = event.status === "live";
  return {
    ...withEvent,
    ahead,
    etaMinutes: live && event.minPerPerson ? ahead * event.minPerPerson : null,
    arriveBy: live && event.minPerPerson ? new Date(nowMs + ahead * event.minPerPerson * 60_000).toISOString() : null,
  };
}

export function visitorBookings(nowMs: number): BookingSummary[] {
  return store(nowMs).bookings.map((booking) => current(nowMs, booking));
}

/** The event page for a code. `null` for unknown codes and drafts. */
export function eventPageByCode(nowMs: number, code: string): EventPage | null {
  const event = mockPublicEvents(nowMs).find((row) => row.code === code);
  if (!event) return null;
  const hosted = mockHostedEvent(nowMs, event.id);
  const mine = visitorBookings(nowMs).find((booking) => booking.event.id === event.id && isActive(booking));
  return {
    ...event,
    description: hosted?.description,
    notify: store(nowMs).notify.has(event.id),
    myBookingId: mine?.id ?? null,
  };
}

/** Why a join was refused, in words the visitor can act on. */
export class JoinRefused extends Error {}

/** `POST /events/:id/bookings`. Only while the queue is open or live, one booking per event, at most three at once. */
export function joinMockQueue(
  nowMs: number,
  eventId: string,
  partySize: number,
  who: { name: string },
  bookingId: string = crypto.randomUUID(),
): BookingSummary {
  const event = mockPublicEvents(nowMs).find((row) => row.id === eventId);
  if (!event) throw new JoinRefused("This event no longer exists.");
  if (!acceptsJoins(event.status)) throw new JoinRefused("This queue is not open.");
  if (partySize < 1 || partySize > event.maxGroupSize) throw new JoinRefused(`Groups of up to ${event.maxGroupSize} can book together.`);
  const active = visitorBookings(nowMs).filter(isActive);
  if (active.some((booking) => booking.event.id === eventId)) throw new JoinRefused("You are already in this queue.");
  if (active.length >= MAX_ACTIVE_BOOKINGS)
    throw new JoinRefused(`You can be in ${MAX_ACTIVE_BOOKINGS} queues at once. Leave one to join this.`);

  const joinedAt = new Date(nowMs).toISOString();
  const hosted = addToMockQueue(nowMs, eventId, { bookingId, name: who.name, partySize, joinedAt });
  const ahead = hosted ? hosted.queue.length - 1 : event.inQueue;
  const booking: BookingSummary = {
    id: bookingId,
    status: "waiting",
    partySize,
    joinedAt,
    event: { id: event.id, code: event.code, name: event.name, venue: event.venue, startsAt: event.startsAt, status: event.status },
    ahead,
    etaMinutes: null,
    aheadAtJoin: ahead,
    arriveBy: null,
  };
  store(nowMs).bookings.unshift(booking);
  store(nowMs).notify.delete(eventId);
  return current(nowMs, booking);
}

/** `POST /bookings/:id/leave`. `false` when there is no active booking to leave. */
export function leaveMockQueue(nowMs: number, bookingId: string): boolean {
  const bookings = store(nowMs).bookings;
  const index = bookings.findIndex((booking) => booking.id === bookingId);
  if (index === -1 || !isActive(current(nowMs, bookings[index]))) return false;
  dropFromMockQueue(nowMs, bookings[index].event.id, bookingId);
  bookings[index] = { ...bookings[index], status: "left", ahead: null, etaMinutes: null, arriveBy: null };
  return true;
}

/** `PUT` / `DELETE /events/:id/notify`. Only for saved events (queue not open yet). Returns the new setting. */
export function setMockNotify(nowMs: number, eventId: string, on: boolean): boolean {
  const event = mockPublicEvents(nowMs).find((row) => row.id === eventId);
  if (!event || (on && !acceptsNotify(event.status))) return false;
  const notify = store(nowMs).notify;
  if (on) notify.add(eventId);
  else notify.delete(eventId);
  return on;
}

/**
 * `GET /me/notify`: events the visitor asked about, soonest first. Ones that have since opened stay (that is the news:
 * "you can join now") until the visitor joins; finished ones drop out.
 */
export function mockNotifyEvents(nowMs: number): EventSummary[] {
  const notify = store(nowMs).notify;
  return mockPublicEvents(nowMs)
    .filter((event) => notify.has(event.id) && (acceptsNotify(event.status) || acceptsJoins(event.status)))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
