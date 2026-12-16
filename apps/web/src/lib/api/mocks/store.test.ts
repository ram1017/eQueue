import { EventSummarySchema, type CreateEventRequest } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { createMockEvent, createdMockEvents } from "./store";

const request: CreateEventRequest = {
  name: "Book fair",
  startsAt: "2026-12-20T10:00:00+05:30",
  place: "Exhibition Centre",
  lat: 12.97,
  lng: 77.59,
  minPerPerson: 3,
  maxPartySize: 4,
  intent: "publish",
};

describe("createMockEvent", () => {
  it("publishes as scheduled with a fresh code, and keeps it", () => {
    const event = createMockEvent(request, { id: "00000000-0000-4000-8000-000000000001" });
    expect(EventSummarySchema.parse(event)).toMatchObject({
      name: "Book fair",
      venue: "Exhibition Centre",
      status: "scheduled",
      inQueue: 0,
      maxGroupSize: 4,
    });
    expect(createdMockEvents()[0]).toBe(event);
  });

  it("saves a draft as a draft", () => {
    expect(createMockEvent({ ...request, intent: "draft" }).status).toBe("draft");
  });

  it("never hands out a code that is already taken", () => {
    const first = createMockEvent(request, { random: () => 0 });
    let calls = 0;
    const second = createMockEvent(request, { random: () => (calls++ < 6 ? 0 : 0.5) });
    expect(first.code).toBe("AAAAAA");
    expect(second.code).not.toBe("AAAAAA");
  });
});
