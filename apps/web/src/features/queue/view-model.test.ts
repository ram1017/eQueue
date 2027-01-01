import { describe, expect, it } from "vitest";
import { buildFixtures } from "@/test/fixtures";
import { bookingToTracker, canLeaveQueue, leaveCopy, trackerBadge } from "./view-model";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildFixtures(NOW);
const byName = (name: string) => {
  const booking = data.bookings.find((b) => b.event.name === name);
  if (!booking) throw new Error(`fixture missing: ${name}`);
  return booking;
};

describe("bookingToTracker", () => {
  it("live: position, wait and progress once the queue is running", () => {
    const state = bookingToTracker(byName("Evening Aarti"), NOW);
    expect(state).toMatchObject({ phase: "live", ahead: 37, unit: "groups", etaMinutes: 45, progress: 12 });
    expect(state.phase === "live" && state.arriveBy).toMatch(/^\d{1,2}:\d{2} (am|pm)$/);
  });

  it("queued: a place in line and when the event starts, no countdown until the host starts", () => {
    expect(bookingToTracker(byName("Temple darshan"), NOW)).toEqual({
      phase: "queued",
      position: 19,
      startsOn: "Tomorrow",
      startClock: "6:30 am",
      startsIn: "in 15h 23m",
    });
  });

  it("paused: the place in line, no wait, and the visitor can still leave", () => {
    const aarti = byName("Evening Aarti");
    const paused = { ...aarti, event: { ...aarti.event, status: "paused" as const }, etaMinutes: null, arriveBy: null };
    const state = bookingToTracker(paused, NOW);
    expect(state).toEqual({ phase: "paused", position: 38 });
    expect(trackerBadge(state)).toEqual({ label: "Paused", tone: "neutral" });
    expect(canLeaveQueue(state)).toBe(true);
    expect(leaveCopy(state).body).toContain("#38 in line");
  });

  it("closed by the host: says the event closed, not that the visitor left", () => {
    const aarti = byName("Evening Aarti");
    const ended = { ...aarti, status: "left" as const, ahead: null, event: { ...aarti.event, status: "closed" as const } };
    expect(bookingToTracker(ended, NOW)).toEqual({ phase: "finished", label: "Event closed", tone: "neutral" });
    expect(bookingToTracker({ ...ended, event: aarti.event }, NOW)).toMatchObject({ label: "Left" });
  });

  it("called: the viewer's turn, whatever the numbers say", () => {
    const called = { ...byName("Evening Aarti"), status: "called" as const, ahead: 0 };
    expect(bookingToTracker(called, NOW)).toEqual({ phase: "called" });
  });

  it("finished: the outcome of a past booking", () => {
    const served = data.bookings.find((b) => b.status === "served")!;
    const noShow = data.bookings.find((b) => b.status === "no_show")!;
    expect(bookingToTracker(served, NOW)).toEqual({ phase: "finished", label: "Served", tone: "ok" });
    expect(bookingToTracker(noShow, NOW)).toEqual({ phase: "finished", label: "No-show", tone: "alert" });
  });
});

describe("trackerBadge", () => {
  it("says Live only for a running queue", () => {
    expect(trackerBadge(bookingToTracker(byName("Evening Aarti"), NOW))).toEqual({ label: "Live", tone: "lime", pulse: true });
  });

  it("says Queued, not Live, while the event has not started", () => {
    const badge = trackerBadge(bookingToTracker(byName("Temple darshan"), NOW));
    expect(badge).toEqual({ label: "Queued", tone: "ok" });
  });
});

describe("canLeaveQueue", () => {
  it("is true while there is a place to give up, false once called or finished", () => {
    expect(canLeaveQueue(bookingToTracker(byName("Evening Aarti"), NOW))).toBe(true);
    expect(canLeaveQueue(bookingToTracker(byName("Temple darshan"), NOW))).toBe(true);
    expect(canLeaveQueue({ phase: "called" })).toBe(false);
    expect(canLeaveQueue({ phase: "finished", label: "Served", tone: "ok" })).toBe(false);
  });
});

describe("leaveCopy", () => {
  it("live: says how many groups are ahead that will be lost", () => {
    const copy = leaveCopy(bookingToTracker(byName("Evening Aarti"), NOW));
    expect(copy.body).toBe("You will lose your place (37 groups ahead). You can rejoin, but at the back.");
  });

  it("live: counts people when every booking is one person", () => {
    const aarti = byName("Evening Aarti");
    const state = bookingToTracker({ ...aarti, ahead: 12, event: { ...aarti.event, maxGroupSize: 1 } }, NOW);
    expect(state).toMatchObject({ ahead: 12, unit: "people" });
    expect(leaveCopy(state).body).toContain("(12 people ahead)");
  });

  it("queued: says which place is lost", () => {
    const copy = leaveCopy(bookingToTracker(byName("Temple darshan"), NOW));
    expect(copy.body).toBe("You will lose your place (#19 in line). You can rejoin while the queue is open, but at the back.");
  });
});
