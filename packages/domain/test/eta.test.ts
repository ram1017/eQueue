import { describe, expect, it } from "vitest";
import { ARRIVAL_BUFFER_MINUTES, arriveBy, etaMinutes, nextPace, peopleAhead } from "../src/eta.ts";

describe("peopleAhead", () => {
  it("adds the party being served now and the parties in line before you", () => {
    expect(peopleAhead({ servingPartySize: 2, partySizesBefore: [1, 3] })).toBe(6);
    expect(peopleAhead({ servingPartySize: null, partySizesBefore: [] })).toBe(0);
  });
});

describe("etaMinutes", () => {
  it("is people ahead times minutes per person, rounded up", () => {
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
