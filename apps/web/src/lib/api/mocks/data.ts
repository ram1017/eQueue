import type { BookingSummary, EventSummary, Me } from "@equeue/contracts";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const IST_OFFSET = 5.5 * HOUR;

export type MockData = {
  me: Me;
  /** Public events: what search and "open now" can see. */
  events: EventSummary[];
  /** Events the signed-in user hosts. */
  hostedEvents: EventSummary[];
  /** The signed-in user's bookings, active ones first by start time, then history. */
  bookings: BookingSummary[];
};

/** Deterministic uuid so fixtures pass the contract's `z.uuid()`. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Fixtures shaped like the API will answer, relative to `nowMs` so the demo never goes stale.
 * Pure: pass the time in (no Date.now here), which keeps it testable.
 */
export function buildMockData(nowMs: number): MockData {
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
    status: "open",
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
    status: "scheduled",
    inQueue: 0,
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
    status: "open",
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

  const live = (
    n: number,
    event: EventSummary,
    over: Pick<BookingSummary, "partySize" | "ahead" | "etaMinutes" | "aheadAtJoin"> & { arriveByMinutes: number },
  ): BookingSummary => ({
    id: id(n),
    status: "waiting",
    partySize: over.partySize,
    joinedAt: iso(nowMs - 20 * MINUTE),
    event: { id: event.id, code: event.code, name: event.name, venue: event.venue, startsAt: event.startsAt },
    ahead: over.ahead,
    etaMinutes: over.etaMinutes,
    aheadAtJoin: over.aheadAtJoin,
    bookedAhead: null,
    arriveBy: iso(Date.parse(event.startsAt) + over.arriveByMinutes * MINUTE),
    reminder: true,
  });

  const planned = (n: number, event: EventSummary, reminder: boolean, bookedAhead: number): BookingSummary => ({
    id: id(n),
    status: "waiting",
    partySize: 2,
    joinedAt: iso(nowMs - DAY),
    event: { id: event.id, code: event.code, name: event.name, venue: event.venue, startsAt: event.startsAt },
    ahead: null,
    etaMinutes: null,
    aheadAtJoin: null,
    bookedAhead,
    arriveBy: null,
    reminder,
  });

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
      event: { id: id(n + 100), code: "PAST01", name, venue, startsAt },
      ahead: null,
      etaMinutes: null,
      aheadAtJoin: null,
      bookedAhead: null,
      arriveBy: null,
      reminder: false,
    };
  };

  return {
    me: { id: id(900), name: "Alex Kumar", phoneVerified: true },
    events: [aarti, kitchen, darshan, festival, cafe, yoga, bookFair],
    hostedEvents: [aarti, draft, healthCamp, bookSwap],
    bookings: [
      live(11, aarti, { partySize: 2, ahead: 37, etaMinutes: 45, aheadAtJoin: 42, arriveByMinutes: 12 }),
      live(12, kitchen, { partySize: 1, ahead: 4, etaMinutes: 12, aheadAtJoin: 9, arriveByMinutes: 10 }),
      planned(13, darshan, true, 18),
      planned(14, festival, false, 3),
      past(21, "served", "Evening Aarti", "Main Hall", 16),
      past(22, "no_show", "Cafe table", "Brew Lab", 23),
      past(23, "served", "Temple darshan", "Gate 2", 41),
    ],
  };
}
