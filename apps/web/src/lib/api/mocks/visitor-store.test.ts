import { BookingSummarySchema, EventPageSchema } from "@equeue/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { advanceMockEvent, mockHostedEvents, removeFromMockQueue, resetMockStore, serveNextMock } from "./store";
import {
  JoinRefused,
  eventPageByCode,
  joinMockQueue,
  leaveMockQueue,
  mockNotifyEvents,
  resetVisitorStore,
  setMockNotify,
  visitorBookings,
} from "./visitor-store";

const NOW = Date.UTC(2026, 11, 14, 9, 37);
const ME = { name: "Alex" };
const page = (code: string) => eventPageByCode(NOW, code)!;
const hosted = (name: string) => mockHostedEvents(NOW).find((e) => e.name === name)!;

beforeEach(() => {
  resetMockStore();
  resetVisitorStore();
});

describe("eventPageByCode", () => {
  it("knows the visitor's booking and notify setting, and hides drafts", () => {
    const aarti = page("XD3T2J");
    expect(EventPageSchema.parse(aarti)).toEqual(aarti);
    expect(aarti.myBookingId).not.toBeNull();
    expect(page("F4ST1V")).toMatchObject({ status: "scheduled", notify: true, myBookingId: null });
    expect(eventPageByCode(NOW, "M3L4DW")).toBeNull();
    expect(eventPageByCode(NOW, "ZZZZZZ")).toBeNull();
  });
});

describe("joinMockQueue", () => {
  it("joins an open hosted queue at the back, and the host sees them", () => {
    const camp = hosted("Community health camp");
    const booking = joinMockQueue(NOW, camp.id, 2, ME, "00000000-0000-4000-8000-000000000777");
    expect(BookingSummarySchema.parse(booking)).toMatchObject({ ahead: 9, etaMinutes: null, event: { status: "open" } });
    expect(hosted("Community health camp").queue.at(-1)).toMatchObject({ name: "Alex", partySize: 2, position: 10 });
  });

  it("refuses saved events, big groups and a second booking in the same event, but not other events", () => {
    expect(() => joinMockQueue(NOW, page("F4ST1V").id, 1, ME)).toThrow(JoinRefused);
    expect(() => joinMockQueue(NOW, hosted("Community health camp").id, 3, ME)).toThrow(/up to 2/);
    expect(() => joinMockQueue(NOW, page("XD3T2J").id, 1, ME)).toThrow(/already/);
    // No cap on how many events a person queues in: only one booking per event.
    joinMockQueue(NOW, page("BR3W7A").id, 1, ME);
    expect(() => joinMockQueue(NOW, page("B7M2QD").id, 1, ME)).not.toThrow();
  });

  it("lets a person who left join the same event again, as a new booking", () => {
    const camp = hosted("Community health camp");
    const first = joinMockQueue(NOW, camp.id, 1, ME, "00000000-0000-4000-8000-000000000778");
    expect(leaveMockQueue(NOW, first.id)).toBe(true);
    const again = joinMockQueue(NOW, camp.id, 1, ME, "00000000-0000-4000-8000-000000000779");
    expect(again).toMatchObject({ id: "00000000-0000-4000-8000-000000000779", status: "waiting" });
    expect(visitorBookings(NOW).filter((b) => b.event.id === camp.id).map((b) => b.status)).toEqual(
      expect.arrayContaining(["left", "waiting"]),
    );
  });
});

describe("a booking follows the host's queue", () => {
  it("queued -> live with a wait -> served", () => {
    const camp = hosted("Community health camp");
    const id = joinMockQueue(NOW, camp.id, 1, ME).id;
    const mine = () => visitorBookings(NOW).find((b) => b.id === id)!;

    advanceMockEvent(NOW, camp.id, "start");
    expect(mine()).toMatchObject({ event: { status: "live" }, ahead: 9, etaMinutes: 45 });

    for (let i = 0; i < 9; i++) serveNextMock(NOW, camp.id);
    expect(mine()).toMatchObject({ ahead: 0, etaMinutes: 0 });
    serveNextMock(NOW, camp.id);
    expect(mine()).toMatchObject({ status: "served", ahead: null });
  });

  it("removed by the host reads as a no-show", () => {
    const camp = hosted("Community health camp");
    const id = joinMockQueue(NOW, camp.id, 1, ME).id;
    advanceMockEvent(NOW, camp.id, "start");
    removeFromMockQueue(NOW, camp.id, id);
    expect(visitorBookings(NOW).find((b) => b.id === id)?.status).toBe("no_show");
  });

  it("leaving frees the place in the host's queue", () => {
    const camp = hosted("Community health camp");
    const id = joinMockQueue(NOW, camp.id, 1, ME).id;
    expect(leaveMockQueue(NOW, id)).toBe(true);
    expect(hosted("Community health camp").queue).toHaveLength(9);
    expect(leaveMockQueue(NOW, id)).toBe(false);
  });
});

describe("notify me", () => {
  it("only for saved events; stays listed once the queue opens, until the visitor joins", () => {
    const swap = hosted("Sunday book swap");
    expect(setMockNotify(NOW, hosted("Evening Aarti").id, true)).toBe(false);
    expect(setMockNotify(NOW, swap.id, true)).toBe(true);
    expect(mockNotifyEvents(NOW).map((e) => e.name).sort()).toEqual(["Food festival entry", "Sunday book swap"]);

    advanceMockEvent(NOW, swap.id, "openQueue");
    expect(mockNotifyEvents(NOW).find((e) => e.id === swap.id)?.status).toBe("open");
    joinMockQueue(NOW, swap.id, 1, ME);
    expect(mockNotifyEvents(NOW).map((e) => e.name)).toEqual(["Food festival entry"]);
  });
});
