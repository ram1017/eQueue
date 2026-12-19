import { describe, expect, it } from "vitest";
import { lastForwardedFor } from "./proxy";

describe("lastForwardedFor", () => {
  it.each([
    ["203.0.113.9", "203.0.113.9"],
    ["203.0.113.9, 10.0.0.1", "10.0.0.1"],
    ["forged, 198.51.100.4 ", "198.51.100.4"],
    ["", null],
    [null, null],
  ])("%s -> %s", (value, expected) => {
    expect(lastForwardedFor(value)).toBe(expected);
  });
});
