import type { BookingSummary } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { bookingToTracker, canLeaveQueue, leaveCopy, progressPercent, stageWords, trackerBadge } from "./view-model";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India

type Over = Partial<Omit<BookingSummary, "event">> & { event?: Partial<BookingSummary["event"]> };
const booking = ({ event, ...over }: Over = {}): BookingSummary => ({
  id: "00000000-0000-4000-8000-000000000001",
  status: "waiting",
  partySize: 2,
  joinedAt: "2026-12-14T09:00:00.000Z",
  ahead: 37,
  etaMinutes: 45,
  aheadAtJoin: 42,
  arriveBy: "2026-12-14T10:12:00.000Z",
  ...over,
  event: {
    id: "00000000-0000-4000-8000-000000000042",
    code: "XD3T2J",
    name: "Evening Aarti",
    venue: "Main Hall",
    startsAt: "2026-12-14T11:30:00.000Z",
    status: "live",
    maxGroupSize: 4,
    ...event,
  },
});
const queued = booking({ ahead: 18, etaMinutes: null, arriveBy: null, event: { status: "open", startsAt: "2026-12-15T01:00:00.000Z" } });
const paused = booking({ etaMinutes: null, arriveBy: null, event: { status: "paused" } });

describe("bookingToTracker", () => {
  it("live: position, wait and progress once the queue is running", () => {
    expect(bookingToTracker(booking(), NOW)).toEqual({ phase: "live", ahead: 37, unit: "groups", etaMinutes: 45, progress: 12, arriveBy: "3:42 pm" });
  });

  it("queued: a place in line and when the event starts, no countdown until the host starts", () => {
    expect(bookingToTracker(queued, NOW)).toEqual({
      phase: "queued",
      position: 19,
      progress: 57,
      startsOn: "Tomorrow",
      startClock: "6:30 am",
      startsIn: "in 15h 23m",
    });
  });

  it("paused: the place in line, no wait, and the visitor can still leave", () => {
    const state = bookingToTracker(paused, NOW);
    expect(state).toEqual({ phase: "paused", position: 38, progress: 12 });
    expect(trackerBadge(state)).toEqual({ label: "Paused", tone: "neutral" });
    expect(canLeaveQueue(state)).toBe(true);
    expect(leaveCopy(state).body).toContain("#38 in line");
  });

  it("closed by the host: says the event closed, not that the visitor left", () => {
    expect(bookingToTracker(booking({ status: "left", ahead: null, event: { status: "closed" } }), NOW)).toEqual({
      phase: "finished",
      label: "Event closed",
      tone: "neutral",
    });
    expect(bookingToTracker(booking({ status: "left", ahead: null }), NOW)).toMatchObject({ label: "Left" });
  });

  it("called: the viewer's turn, whatever the numbers say", () => {
    expect(bookingToTracker(booking({ status: "called", ahead: 0 }), NOW)).toEqual({ phase: "called" });
  });

  it("finished: the outcome of a past booking", () => {
    expect(bookingToTracker(booking({ status: "served", ahead: null }), NOW)).toEqual({ phase: "finished", label: "Served", tone: "ok" });
    expect(bookingToTracker(booking({ status: "no_show", ahead: null }), NOW)).toEqual({ phase: "finished", label: "No-show", tone: "alert" });
  });
});

describe("trackerBadge", () => {
  it("says Live only for a running queue", () => {
    expect(trackerBadge(bookingToTracker(booking(), NOW))).toEqual({ label: "Live", tone: "lime", pulse: true });
    expect(trackerBadge(bookingToTracker(queued, NOW))).toEqual({ label: "Queued", tone: "ok" });
  });
});

describe("leaving", () => {
  it("is possible while there is a place to give up, not once called or finished", () => {
    expect(canLeaveQueue(bookingToTracker(booking(), NOW))).toBe(true);
    expect(canLeaveQueue(bookingToTracker(queued, NOW))).toBe(true);
    expect(canLeaveQueue({ phase: "called" })).toBe(false);
    expect(canLeaveQueue({ phase: "finished", label: "Served", tone: "ok" })).toBe(false);
  });

  it("says which place is lost", () => {
    expect(leaveCopy(bookingToTracker(booking(), NOW)).body).toBe("You will lose your place (37 groups ahead). You can rejoin, but at the back.");
    expect(leaveCopy(bookingToTracker(queued, NOW)).body).toBe(
      "You will lose your place (#19 in line). You can rejoin while the queue is open, but at the back.",
    );
  });
});

describe("stageWords", () => {
  const words = (value: BookingSummary) => {
    const state = bookingToTracker(value, NOW);
    if (state.phase === "called" || state.phase === "finished") throw new Error("no stage words");
    return stageWords(state);
  };

  it("live: how many ahead, the wait, and when to arrive", () => {
    expect(words(booking())).toEqual({ numeral: "37", caption: "groups ahead", foot: ["About 45 min", "Arrive by 3:42 pm"] });
    expect(words(booking({ ahead: 1 })).caption).toBe("group ahead");
  });

  it("live: counts people when every booking is one person", () => {
    const single = (ahead: number) => words(booking({ ahead, event: { maxGroupSize: 1 } })).caption;
    expect([12, 1].map(single)).toEqual(["people ahead", "person ahead"]);
  });

  it("live: does not invent a wait that is not known, and does not say 0 min", () => {
    expect(words(booking({ etaMinutes: null, arriveBy: null })).foot).toEqual(["We will tell you when to arrive"]);
    expect(words(booking({ ahead: 0, etaMinutes: 0 })).foot).toEqual(["Any moment now", "Arrive by 3:42 pm"]);
  });

  it("queued and paused: the place in line", () => {
    expect(words(queued)).toEqual({ numeral: "#19", caption: "your place in line", foot: ["Event starts tomorrow, 6:30 am, in 15h 23m"] });
    expect(words({ ...queued, event: { ...queued.event, startsAt: "2026-12-20T05:30:00.000Z" } }).foot).toEqual(["Event starts Sun 20 Dec, 11:00 am, in 5 days"]);
    expect(words(paused)).toEqual({ numeral: "#38", caption: "your place in line", foot: [] });
  });
});

describe("progressPercent", () => {
  it("is the share of the original line that has moved, within 0-100", () => {
    expect([37, 21, 0, 50].map((ahead) => progressPercent(ahead, 42))).toEqual([12, 50, 100, 0]);
  });

  it("has no progress to show without a starting size, until it is your turn", () => {
    expect([progressPercent(5, null), progressPercent(0, null), progressPercent(0, 0)]).toEqual([0, 100, 100]);
  });
});
