import { describe, expect, it } from "vitest";
import { EVENT_LOOKUP_LIMITS, JOIN_LIMITS, SEARCH_LIMITS, type RateLimitWindow } from "../src/rate-limits.ts";

/** Hits allowed per minute, to compare windows of different lengths. */
const perMinute = (limit: RateLimitWindow) => (limit.max * 60) / limit.windowSeconds;

describe("rate limits", () => {
  it("let a shared network (venue Wi-Fi, carrier NAT) through far more often than one account", () => {
    expect(perMinute(EVENT_LOOKUP_LIMITS.perIp)).toBeGreaterThanOrEqual(10 * perMinute(EVENT_LOOKUP_LIMITS.perUser));
    expect(perMinute(JOIN_LIMITS.perIp)).toBeGreaterThanOrEqual(10 * perMinute(JOIN_LIMITS.perUser));
    expect(perMinute(SEARCH_LIMITS.perIp)).toBeGreaterThanOrEqual(10 * perMinute(SEARCH_LIMITS.perUser));
  });

  it("allow fewer wrong codes than lookups, so guessing codes is slow", () => {
    expect(perMinute(EVENT_LOOKUP_LIMITS.missesPerUser)).toBeLessThan(perMinute(EVENT_LOOKUP_LIMITS.perUser));
  });
});
