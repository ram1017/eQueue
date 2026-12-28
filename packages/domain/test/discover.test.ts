import { describe, expect, it } from "vitest";
import { DISCOVER_RULES, type DiscoverCandidate, discoverReason, distanceKm, rankDiscover } from "../src/discover.ts";

const NOW = Date.parse("2026-12-28T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const event = (over: Partial<DiscoverCandidate> = {}): DiscoverCandidate => ({
  status: "open",
  inQueue: 0,
  startsAtMs: NOW + 24 * HOUR,
  queueOpensAtMs: null,
  distanceKm: null,
  ...over,
});

describe("distanceKm", () => {
  it("measures straight-line km", () => {
    // Technopark to Thiruvananthapuram Central: about 11 km.
    const km = distanceKm({ lat: 8.5578, lng: 76.8807 }, { lat: 8.4875, lng: 76.952 });
    expect(km).toBeGreaterThan(10);
    expect(km).toBeLessThan(12);
    expect(distanceKm({ lat: 8.5, lng: 76.9 }, { lat: 8.5, lng: 76.9 })).toBe(0);
  });
});

describe("discoverReason", () => {
  it("prefers nearby, then trending, then opening soon", () => {
    expect(discoverReason(event({ distanceKm: 3, inQueue: 50 }), NOW)).toBe("nearby");
    expect(discoverReason(event({ distanceKm: 30, inQueue: DISCOVER_RULES.trendingInQueue }), NOW)).toBe("trending");
    expect(discoverReason(event({ status: "scheduled", queueOpensAtMs: NOW + 2 * HOUR }), NOW)).toBe("soon");
  });

  it("leaves out quiet queues, far-off saved events, drafts and finished events", () => {
    expect(discoverReason(event({ inQueue: 3 }), NOW)).toBeNull();
    expect(discoverReason(event({ status: "scheduled", startsAtMs: NOW + 72 * HOUR }), NOW)).toBeNull();
    expect(discoverReason(event({ status: "draft", distanceKm: 1 }), NOW)).toBeNull();
    expect(discoverReason(event({ status: "closed", distanceKm: 1, inQueue: 99 }), NOW)).toBeNull();
  });

  it("uses the start time when no queue opening time is planned", () => {
    expect(discoverReason(event({ status: "scheduled", startsAtMs: NOW + 5 * HOUR }), NOW)).toBe("soon");
  });
});

describe("rankDiscover", () => {
  it("orders by reason, then closest, longest queue, soonest; and caps the list", () => {
    const ranked = rankDiscover(
      [
        { id: "soon", ...event({ status: "scheduled", queueOpensAtMs: NOW + HOUR }) },
        { id: "busy", ...event({ inQueue: 40 }) },
        { id: "far-near", ...event({ distanceKm: 8 }) },
        { id: "busier", ...event({ inQueue: 80 }) },
        { id: "close", ...event({ distanceKm: 1 }) },
        { id: "quiet", ...event() },
      ],
      NOW,
    );
    expect(ranked.map((e) => e.id)).toEqual(["close", "far-near", "busier", "busy", "soon"]);
    expect(ranked[0]?.reason).toBe("nearby");

    const many = Array.from({ length: 30 }, () => event({ inQueue: 20 }));
    expect(rankDiscover(many, NOW)).toHaveLength(DISCOVER_RULES.limit);
  });
});
