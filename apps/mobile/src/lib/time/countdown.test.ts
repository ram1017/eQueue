import { describe, expect, it } from "vitest";
import { formatSeconds, secondsLeft } from "./countdown";

describe("secondsLeft", () => {
  it("rounds up, so it shows 0:01 until the very end", () => {
    expect(secondsLeft(30_000, 0)).toBe(30);
    expect(secondsLeft(30_000, 29_001)).toBe(1);
    expect(secondsLeft(30_000, 30_000)).toBe(0);
  });

  it("is 0, never negative, after a long visit to the mail app", () => {
    expect(secondsLeft(30_000, 95_000)).toBe(0);
  });
});

describe("formatSeconds", () => {
  it("reads like a clock", () => {
    expect(formatSeconds(30)).toBe("0:30");
    expect(formatSeconds(7)).toBe("0:07");
  });
});
