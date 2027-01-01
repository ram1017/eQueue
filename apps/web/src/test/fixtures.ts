// Test fixtures for the view-model tests. Never imported by app code.
import type { BookingSummary, EventSummary, HostQueueEntry, Me } from "@equeue/contracts";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const IST_OFFSET = 5.5 * HOUR;

export type Fixtures = {
  me: Me;
  /** Public events: what search and "open now" can see. */
  events: EventSummary[];
  /** Events the signed-in user hosts. */
  hostedEvents: EventSummary[];
  /** The signed-in user's bookings, active ones first by start time, then history. */
  bookings: BookingSummary[];
  /** Saved events (queue not open yet) the user asked to be notified about. */
  notify: string[];
};

/** Deterministic uuid so fixtures pass the contract's `z.uuid()`. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Test fixtures shaped like the API answers, relative to `nowMs`. Pure: pass the time in (no Date.now here).
 * Test-only (the app reads the real API since F7; the mock layer was removed on 2026-12-28).
 */
export function buildFixtures(nowMs: number): Fixtures {
  const todayStart = Math.floor((nowMs + IST_OFFSET) / DAY) * DAY - IST_OFFSET; // 00:00 India time
  const endOfToday = todayStart + DAY - MINUTE;
  /** "Later today": `ms` from now, but never past midnight so it stays on today's tab. */
  const laterToday = (ms: number) => Math.min(nowMs + ms, endOfToday);
  /** Clock time on a day offset from today, India time. */
  const onDay = (days: number, hour: number, minute = 0) =>
    iso(todayStart + days * DAY + hour * HOUR + minute * MINUTE);

  const aarti: EventSummary = {
    id: id(1),
    code: "XD3T2J",
    name: "Evening Aarti",
    venue: "Main Hall",
    startsAt: iso(laterToday(90 * MINUTE)),
    status: "live",
    inQueue: 142,
    estWaitMinutes: 35,
    maxGroupSize: 5,
  };
  const kitchen: EventSummary = {
    id: id(2),
    code: "B7M2QD",
    name: "Cloud kitchen pickup",
    venue: "Spice Box",
    startsAt: iso(laterToday(4 * HOUR)),
    status: "live",
    inQueue: 24,
    estWaitMinutes: 12,
    maxGroupSize: 4,
  };
  const darshan: EventSummary = {
    id: id(3),
    code: "K9P4QA",
    name: "Temple darshan",
    venue: "Gate 2",
    startsAt: onDay(1, 6, 30),
    status: "open",
    inQueue: 31,
    estWaitMinutes: 0,
    maxGroupSize: 5,
  };
  const festival: EventSummary = {
    id: id(4),
    code: "F4ST1V",
    name: "Food festival entry",
    venue: "Ground",
    startsAt: onDay(2, 11),
    status: "scheduled",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: 6,
  };
  const cafe: EventSummary = {
    id: id(5),
    code: "BR3W7A",
    name: "Cafe table",
    venue: "Brew Lab",
    startsAt: iso(laterToday(30 * MINUTE)),
    status: "live",
    inQueue: 18,
    estWaitMinutes: 20,
    maxGroupSize: 4,
  };
  const yoga: EventSummary = {
    id: id(6),
    code: "Y0G4AM",
    name: "Sunrise yoga",
    venue: "Riverside Park",
    startsAt: onDay(1, 6),
    status: "scheduled",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: 3,
  };
  const bookFair: EventSummary = {
    id: id(8),
    code: "C0M1CF",
    name: "Comic book fair",
    venue: "Exhibition Centre",
    startsAt: onDay(1, 10),
    status: "scheduled",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: 4,
  };
  const healthCamp: EventSummary = {
    id: id(9),
    code: "H3ALTH",
    name: "Community health camp",
    venue: "Ward 12 Hall",
    startsAt: laterToday(3 * HOUR) === endOfToday ? onDay(1, 10) : iso(laterToday(3 * HOUR)),
    status: "open",
    inQueue: 9,
    estWaitMinutes: 45,
    maxGroupSize: 2,
  };
  const bookSwap: EventSummary = {
    id: id(10),
    code: "BKSWP2",
    name: "Sunday book swap",
    venue: "Riverside Library",
    startsAt: onDay(2, 11),
    status: "scheduled",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: 3,
    queueOpensAt: onDay(2, 9),
  };
  const draft: EventSummary = {
    id: id(7),
    code: "M3L4DW",
    name: "Diwali mela entry",
    venue: "Fairground",
    startsAt: onDay(4, 18),
    status: "draft",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: 5,
  };

  const eventOf = (event: EventSummary): BookingSummary["event"] => ({
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    maxGroupSize: event.maxGroupSize,
  });

  /** Joined while the queue was open. Live events have a wait and an arrival time; queued ones only a place. */
  const active = (
    n: number,
    event: EventSummary,
    over: Pick<BookingSummary, "partySize" | "ahead" | "aheadAtJoin"> & { etaMinutes?: number; arriveByMinutes?: number },
  ): BookingSummary => {
    const live = event.status === "live";
    return {
      id: id(n),
      status: "waiting",
      partySize: over.partySize,
      joinedAt: iso(nowMs - 20 * MINUTE),
      event: eventOf(event),
      ahead: over.ahead,
      etaMinutes: live ? (over.etaMinutes ?? null) : null,
      aheadAtJoin: over.aheadAtJoin,
      arriveBy: live && over.arriveByMinutes !== undefined ? iso(nowMs + over.arriveByMinutes * MINUTE) : null,
    };
  };

  const past = (
    n: number,
    status: BookingSummary["status"],
    name: string,
    venue: string,
    daysAgo: number,
  ): BookingSummary => {
    const startsAt = iso(todayStart - daysAgo * DAY + 17 * HOUR);
    return {
      id: id(n),
      status,
      partySize: 2,
      joinedAt: startsAt,
      event: { id: id(n + 100), code: "PAST01", name, venue, startsAt, status: "closed", maxGroupSize: 4 },
      ahead: null,
      etaMinutes: null,
      aheadAtJoin: null,
      arriveBy: null,
    };
  };

  return {
    me: { id: id(900), name: "Alex Kumar", verified: true, notifyEmail: null },
    events: [aarti, kitchen, darshan, festival, cafe, yoga, bookFair],
    hostedEvents: [aarti, draft, healthCamp, bookSwap],
    bookings: [
      active(11, aarti, { partySize: 2, ahead: 37, etaMinutes: 45, aheadAtJoin: 42, arriveByMinutes: 33 }),
      active(13, darshan, { partySize: 2, ahead: 18, aheadAtJoin: 18 }),
      past(21, "served", "Evening Aarti", "Main Hall", 16),
      past(22, "no_show", "Cafe table", "Brew Lab", 23),
      past(23, "served", "Temple darshan", "Gate 2", 41),
    ],
    notify: [festival.id],
  };
}

const NAMES = ["Rahul", "Meera", "Sam", "Dev", "Priya", "Arjun", "Fatima", "Kiran", "Neha", "Joseph", "Asha", "Vikram"];

/** A believable queue of `size` parties that joined over the last while, first in line first. */
export function fakeQueue(eventId: string, size: number, nowMs: number): HostQueueEntry[] {
  return Array.from({ length: size }, (_, i) => ({
    bookingId: `${eventId.slice(0, 24)}${String(500_000 + i).padStart(12, "0")}`,
    position: i + 1,
    name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}`,
    partySize: (i % 3) + 1,
    joinedAt: new Date(nowMs - (size - i) * 2 * MINUTE).toISOString(),
  }));
}
