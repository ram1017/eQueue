import { describe, expect, it } from "vitest";
import { buildLane, progressPercent } from "./queue-math";

describe("buildLane", () => {
  it("draws every person as a box when 10 or fewer are ahead", () => {
    expect(buildLane(6)).toEqual({ boxes: 6, hidden: 0, youPosition: 7 });
    expect(buildLane(10)).toEqual({ boxes: 10, hidden: 0, youPosition: 11 });
  });

  it("collapses the rest into a count after 10 boxes", () => {
    expect(buildLane(37)).toEqual({ boxes: 10, hidden: 27, youPosition: 38 });
    expect(buildLane(11)).toEqual({ boxes: 10, hidden: 1, youPosition: 12 });
  });

  it("is just the viewer when nobody is ahead", () => {
    expect(buildLane(0)).toEqual({ boxes: 0, hidden: 0, youPosition: 1 });
  });
});

describe("progressPercent", () => {
  it("is the share of the original line that has moved", () => {
    expect(progressPercent(37, 42)).toBe(12);
    expect(progressPercent(21, 42)).toBe(50);
    expect(progressPercent(0, 42)).toBe(100);
  });

  it("stays within 0-100 even if the line grew", () => {
    expect(progressPercent(50, 42)).toBe(0);
  });

  it("has no progress to show without a starting size, until it is your turn", () => {
    expect(progressPercent(5, null)).toBe(0);
    expect(progressPercent(0, null)).toBe(100);
    expect(progressPercent(0, 0)).toBe(100);
  });
});
