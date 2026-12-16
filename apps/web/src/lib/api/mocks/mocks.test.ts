import {
  DiscoverListSchema,
  EventListSchema,
  MeSchema,
  MyBookingsResponseSchema,
} from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { buildMockData } from "./data";
import { selectBooking, selectBookings, selectDiscover, selectEvents } from "./queries";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildMockData(NOW);

describe("mock data", () => {
  it("satisfies the API contract, so screens built on it will survive the real API", () => {
    expect(MeSchema.parse(data.me)).toEqual(data.me);
    expect(EventListSchema.parse(data.events)).toHaveLength(data.events.length);
    expect(EventListSchema.parse(data.hostedEvents)).toHaveLength(data.hostedEvents.length);
    expect(MyBookingsResponseSchema.parse(data.bookings)).toHaveLength(data.bookings.length);
  });

  it("keeps today's events on today even late in the evening", () => {
    const lateNight = buildMockData(Date.UTC(2026, 11, 14, 17, 45)); // 23:15 in India
    const today = selectBookings(lateNight, "upcoming");
    expect(today.length).toBeGreaterThan(0);
  });
});

describe("selectBookings", () => {
  it("upcoming: every active booking, soonest first", () => {
    const names = selectBookings(data, "upcoming").map((b) => b.event.name);
    expect(names).toEqual(["Evening Aarti", "Temple darshan"]);
  });

  it("past: finished bookings, most recent first", () => {
    const rows = selectBookings(data, "past");
    expect(rows.map((b) => b.status)).toEqual(["served", "no_show", "served"]);
    expect(rows.map((b) => b.event.name)).toEqual(["Evening Aarti", "Cafe table", "Temple darshan"]);
  });
});

describe("selectBooking", () => {
  it("finds a booking by id and returns null for an unknown one", () => {
    const first = data.bookings[0];
    expect(selectBooking(data, first.id)).toEqual(first);
    expect(selectBooking(data, "00000000-0000-4000-8000-0000000000ff")).toBeNull();
  });
});

describe("selectEvents", () => {
  it("lists events you can join now (queue open or live), shortest wait first, when there is no query", () => {
    const names = selectEvents(data, {}).map((e) => e.name);
    expect(names).toEqual(["Temple darshan", "Cloud kitchen pickup", "Cafe table", "Evening Aarti"]);
  });

  it("finds events by name, venue or code, ignoring case", () => {
    expect(selectEvents(data, { q: "aarti" }).map((e) => e.name)).toEqual(["Evening Aarti"]);
    expect(selectEvents(data, { q: "gate" }).map((e) => e.name)).toEqual(["Temple darshan"]);
    expect(selectEvents(data, { q: "xd3t" }).map((e) => e.name)).toEqual(["Evening Aarti"]);
  });

  it("includes scheduled events in a search but never drafts", () => {
    expect(selectEvents(data, { q: "yoga" })).toHaveLength(1);
    expect(selectEvents(data, { q: "diwali" })).toHaveLength(0);
  });

  it("returns nothing when nothing matches", () => {
    expect(selectEvents(data, { q: "zzz" })).toEqual([]);
  });
});

describe("selectDiscover", () => {
  it("suggests joinable events the user is not in, trending first, then soonest", () => {
    const rows = selectDiscover(data);
    expect(rows.map((e) => [e.name, e.reason])).toEqual([
      ["Cafe table", "trending"],
      ["Cloud kitchen pickup", "trending"],
      ["Sunrise yoga", "nearby"],
      ["Comic book fair", "nearby"],
      ["Food festival entry", "nearby"],
    ]);
    expect(DiscoverListSchema.parse(rows)).toHaveLength(5);
  });
});
