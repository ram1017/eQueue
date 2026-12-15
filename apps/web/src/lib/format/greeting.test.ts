import { describe, expect, it } from "vitest";
import { getGreeting } from "./greeting";

describe("getGreeting", () => {
  it.each([
    [5, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [16, "Good afternoon"],
    [17, "Good evening"],
    [21, "Good evening"],
    [22, "Hello"],
    [0, "Hello"],
    [4, "Hello"],
  ])("hour %i -> %s", (hour, expected) => {
    expect(getGreeting(hour)).toBe(expected);
  });
});
