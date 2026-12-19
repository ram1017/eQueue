import { HostEventSchema } from "@equeue/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import {
  advanceMockEvent,
  mockHostedEvents,
  removeFromMockQueue,
  resetMockStore,
  serveNextMock,
} from "./store";

const NOW = Date.UTC(2026, 11, 14, 9, 37);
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

