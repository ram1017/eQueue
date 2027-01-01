import { describe, expect, it } from "vitest";
import { ARRIVAL_BUFFER_MINUTES, arriveBy, etaMinutes, nextPace, peopleAhead } from "../src/eta.ts";

describe("peopleAhead", () => {
  // Line A(2) B(1) C(3) D(2) E(1): D joined after 6 people, E after 8.
  it("is everyone who joined before you, less those gone from the front, plus the party being served", () => {
    expect(peopleAhead({ servingPartySize: null, peopleBefore: 6, front: 0, goneBefore: 0 })).toBe(6);
    // A (2) was called: gone from the front, but being served.
    expect(peopleAhead({ servingPartySize: 2, peopleBefore: 6, front: 2, goneBefore: 0 })).toBe(6);
  });

  it("takes off people who left from the middle ahead of you", () => {
    // C (3) left from the middle: ahead of D and E.
    expect(peopleAhead({ servingPartySize: 2, peopleBefore: 6, front: 2, goneBefore: 3 })).toBe(3);
    expect(peopleAhead({ servingPartySize: 2, peopleBefore: 8, front: 2, goneBefore: 3 })).toBe(5);
  });

  it("is never below zero", () => {
    expect(peopleAhead({ servingPartySize: null, peopleBefore: 0, front: 4, goneBefore: 0 })).toBe(0);
  });
});

describe("etaMinutes", () => {
  it("is bookings ahead times minutes per booking, rounded up", () => {
    expect(etaMinutes(6, 2.5)).toBe(15);
    expect(etaMinutes(3, 1.1)).toBe(4);
    expect(etaMinutes(0, 3)).toBe(0);
    expect(etaMinutes(25, 2.2)).toBe(55); // 55.00000000000001 in floating point
  });

  it("is unknown without a pace", () => {
    expect(etaMinutes(6, null)).toBeNull();
  });
});

describe("arriveBy", () => {
  const now = Date.UTC(2026, 11, 21, 9, 0);
  it(`is a little (${ARRIVAL_BUFFER_MINUTES} min) before your expected turn, never in the past`, () => {
    expect(arriveBy(now, 20)).toBe(new Date(now + 15 * 60_000).toISOString());
    expect(arriveBy(now, 2)).toBe(new Date(now).toISOString());
  });

  it("is unknown without an ETA", () => {
    expect(arriveBy(now, null)).toBeNull();
  });
});

describe("nextPace", () => {
  it("takes the first sample as the pace", () => {
    expect(nextPace(null, 4)).toBe(4);
  });

  it("moves 30% of the way towards each new sample", () => {
    expect(nextPace(2, 4)).toBeCloseTo(2.6);
    expect(nextPace(4, 2)).toBeCloseTo(3.4);
  });

  it("caps a sample at 3 times the pace, so one long pause does not wreck the estimate", () => {
    expect(nextPace(2, 60)).toBeCloseTo(0.3 * 6 + 0.7 * 2);
  });
});
