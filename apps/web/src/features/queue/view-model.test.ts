import { describe, expect, it } from "vitest";
import { buildMockData } from "@/lib/api/mocks/data";
import { bookingToTracker, canLeaveQueue, leaveCopy, trackerBadge } from "./view-model";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildMockData(NOW);
const byName = (name: string) => {
  const booking = data.bookings.find((b) => b.event.name === name);
  if (!booking) throw new Error(`fixture missing: ${name}`);
  return booking;
};

describe("bookingToTracker", () => {
  it("live: position, wait and progress once the queue is running", () => {
    const state = bookingToTracker(byName("Evening Aarti"), NOW);
    expect(state).toMatchObject({ phase: "live", ahead: 37, etaMinutes: 45, progress: 12 });
    expect(state.phase === "live" && state.arriveBy).toMatch(/^\d{1,2}:\d{2} (am|pm)$/);
  });

  it("scheduled: the start time instead of a position when the queue has not started", () => {
    expect(bookingToTracker(byName("Temple darshan"), NOW)).toEqual({
      phase: "scheduled",
      startsOn: "Tomorrow",
      startClock: "6:30 am",
      startsIn: "in 15h 23m",
      bookedAhead: 18,
      reminder: true,
    });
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

  it("shows the start time, not Live, for a queue that has not started", () => {
    const badge = trackerBadge(bookingToTracker(byName("Temple darshan"), NOW));
    expect(badge).toEqual({ label: "Starts Tomorrow, 6:30 am", tone: "neutral" });
    expect(badge.pulse).toBeUndefined();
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
  it("live: says how many people are ahead that will be lost", () => {
    const copy = leaveCopy(bookingToTracker(byName("Evening Aarti"), NOW));
    expect(copy.body).toBe("You will lose your place (37 ahead). You can rejoin, but at the back.");
  });

  it("scheduled: says the booking is cancelled and how many booked ahead", () => {
    const copy = leaveCopy(bookingToTracker(byName("Temple darshan"), NOW));
    expect(copy.body).toBe("Your booking will be cancelled and you will lose your place (18 ahead). You can book again while the event is open.");
  });

  it("does not invent a number when none is known", () => {
    const state = { ...bookingToTracker(byName("Temple darshan"), NOW), bookedAhead: null } as ReturnType<typeof bookingToTracker>;
    expect(leaveCopy(state).body).toContain("lose your place.");
  });
});
