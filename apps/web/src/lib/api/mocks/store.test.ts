import { HostEventSchema, type CreateEventRequest } from "@equeue/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import {
  advanceMockEvent,
  createMockEvent,
  mockHostedEvent,
  mockHostedEvents,
  removeFromMockQueue,
  resetMockStore,
  serveNextMock,
  updateMockDraft,
} from "./store";

const NOW = Date.UTC(2026, 11, 14, 9, 37);
const request: CreateEventRequest = {
  name: "Book fair",
  startsAt: "2026-12-20T10:00:00+05:30",
  place: "Exhibition Centre",
  lat: 12.97,
  lng: 77.59,
  minPerPerson: 3,
  maxPartySize: 4,
  intent: "publish",
  queueOpens: "now",
};
const byName = (name: string) => mockHostedEvents(NOW).find((event) => event.name === name)!;

beforeEach(resetMockStore);

describe("fixtures", () => {
  it("cover every host section and satisfy the contract", () => {
    const events = mockHostedEvents(NOW);
    expect(events.map((e) => e.status).sort()).toEqual(["draft", "live", "open", "scheduled"]);
    for (const event of events) expect(HostEventSchema.parse(event)).toEqual(event);
    expect(byName("Evening Aarti").queue).toHaveLength(142);
  });
});

describe("createMockEvent", () => {
  it("opens the queue now, saves it for later, or keeps a draft", () => {
    expect(createMockEvent(NOW, request).status).toBe("open");
    const later = createMockEvent(NOW, { ...request, queueOpens: "scheduled", queueOpensAt: "2026-12-20T08:00:00+05:30" });
    expect(later).toMatchObject({ status: "scheduled", queueOpensAt: "2026-12-20T08:00:00+05:30" });
    expect(createMockEvent(NOW, { ...request, intent: "draft" }).status).toBe("draft");
    expect(mockHostedEvents(NOW)[0]).toBe(mockHostedEvents(NOW).find((e) => e.status === "draft" && e.name === "Book fair"));
  });

  it("never hands out a code that is already taken", () => {
    const first = createMockEvent(NOW, request, { random: () => 0 });
    let calls = 0;
    const second = createMockEvent(NOW, request, { random: () => (calls++ < 6 ? 0 : 0.5) });
    expect(first.code).toBe("AAAAAA");
    expect(second.code).not.toBe("AAAAAA");
  });
});

describe("host flow", () => {
  it("saved -> open queue -> start event, never skipping a step", () => {
    const saved = byName("Sunday book swap");
    expect(advanceMockEvent(NOW, saved.id, "start")).toBeNull();
    expect(advanceMockEvent(NOW, saved.id, "openQueue")).toMatchObject({ status: "open", queueOpensAt: undefined });
    expect(advanceMockEvent(NOW, saved.id, "start")?.status).toBe("live");
  });

  it("serves the first party and renumbers the rest", () => {
    const aarti = byName("Evening Aarti");
    const [first, second] = aarti.queue;
    const after = serveNextMock(NOW, aarti.id)!;
    expect(after.queue[0]).toMatchObject({ bookingId: second.bookingId, position: 1 });
    expect(after.queue.some((e) => e.bookingId === first.bookingId)).toBe(false);
    expect(after.inQueue).toBe(141);
  });

  it("removes one party anywhere in the line", () => {
    const aarti = byName("Evening Aarti");
    const third = aarti.queue[2];
    const after = removeFromMockQueue(NOW, aarti.id, third.bookingId)!;
    expect(after.queue).toHaveLength(141);
    expect(after.queue[2].position).toBe(3);
    expect(removeFromMockQueue(NOW, aarti.id, third.bookingId)).toBeNull();
  });

  it("only serves or removes while the event is live", () => {
    const queued = byName("Community health camp");
    expect(serveNextMock(NOW, queued.id)).toBeNull();
    expect(removeFromMockQueue(NOW, queued.id, queued.queue[0].bookingId)).toBeNull();
  });
});

describe("updateMockDraft", () => {
  it("finishes a draft and refuses anything that is not a draft", () => {
    const draft = byName("Diwali mela entry");
    const updated = updateMockDraft(NOW, draft.id, request)!;
    expect(updated).toMatchObject({ id: draft.id, code: draft.code, name: "Book fair", status: "open" });
    expect(mockHostedEvent(NOW, draft.id)?.name).toBe("Book fair");
    expect(updateMockDraft(NOW, draft.id, request)).toBeNull();
  });
});
