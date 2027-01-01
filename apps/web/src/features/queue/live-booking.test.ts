import type { BookingSummary } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { MAX_RETRY_MS, readLiveBooking, retryDelayMs } from "./live-booking";

const booking: BookingSummary = {
  id: "00000000-0000-4000-8000-000000000001",
  status: "waiting",
  partySize: 2,
  joinedAt: "2026-12-14T09:00:00.000Z",
  event: {
    id: "00000000-0000-4000-8000-000000000042",
    code: "XD3T2J",
    name: "Evening Aarti",
    venue: "Main Hall",
    startsAt: "2026-12-14T11:30:00.000Z",
    status: "live",
    maxGroupSize: 4,
  },
  ahead: 4,
  etaMinutes: 12,
  aheadAtJoin: 6,
  arriveBy: "2026-12-14T09:47:00.000Z",
};

describe("readLiveBooking", () => {
  it("takes the new numbers of the same booking", () => {
    const next = { ...booking, ahead: 3, etaMinutes: 9 };
    expect(readLiveBooking(booking, JSON.stringify(next))).toEqual(next);
  });

  it("takes a finished booking (the stream's last message)", () => {
    const served = { ...booking, status: "served", ahead: null, etaMinutes: null, aheadAtJoin: null, arriveBy: null };
    expect(readLiveBooking(booking, JSON.stringify(served))).toEqual(served);
  });

  it("keeps the current booking for broken JSON, a wrong shape, or another booking", () => {
    expect(readLiveBooking(booking, "{not json")).toBe(booking);
    expect(readLiveBooking(booking, JSON.stringify({ ahead: 1 }))).toBe(booking);
    const other = { ...booking, id: "00000000-0000-4000-8000-000000000002" };
    expect(readLiveBooking(booking, JSON.stringify(other))).toBe(booking);
  });
});

describe("retryDelayMs", () => {
  it("doubles from 1 s and stops at 30 s", () => {
    expect([0, 1, 2, 3, 4].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000, 16_000]);
    expect(retryDelayMs(5)).toBe(MAX_RETRY_MS);
    expect(retryDelayMs(50)).toBe(MAX_RETRY_MS);
  });
});
