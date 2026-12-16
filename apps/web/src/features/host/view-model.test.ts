import type { HostEvent } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { fakeQueue } from "@/lib/api/mocks/store";
import { hostPageView } from "./view-model";

const NOW = Date.UTC(2026, 11, 14, 9, 37);
const ID = "00000000-0000-4000-8000-000000000042";
const event = (over: Partial<HostEvent>): HostEvent => ({
  id: ID,
  code: "XD3T2J",
  name: "Evening Aarti",
  venue: "Main Hall",
  startsAt: "2026-12-14T11:30:00.000Z",
  status: "open",
  inQueue: 0,
  estWaitMinutes: 0,
  maxGroupSize: 5,
  queue: [],
  ...over,
});

describe("hostPageView", () => {
  it("saved: offers Open queue, mentions the planned time, hides the queue", () => {
    const view = hostPageView(event({ status: "scheduled", queueOpensAt: "2026-12-14T10:30:00.000Z" }), NOW);
    expect(view.action).toEqual({ kind: "openQueue", label: "Open queue" });
    expect(view.body).toMatch(/^Planned for Today, 4:00 pm\./);
    expect(view.showQueue).toBe(false);
    expect(view.details.find((d) => d.label === "Queue opens")?.value).toBe("Today, 4:00 pm (you open it)");
  });

  it("queued: offers Start event, shows the queue read-only and refreshes", () => {
    const queue = fakeQueue(ID, 3, NOW);
    const view = hostPageView(event({ status: "open", queue, minPerPerson: 4 }), NOW);
    expect(view.action?.kind).toBe("start");
    expect(view).toMatchObject({ showQueue: true, canRemove: false, live: true, nowServing: null });
    expect(view.stats).toEqual([
      { label: "Waiting", value: "3 groups" },
      { label: "People", value: String(queue.reduce((n, e) => n + e.partySize, 0)) },
      { label: "Est. wait", value: "~12 min" },
      { label: "Code", value: "XD3T2J" },
    ]);
  });

  it("live: serves the front party and lets the host remove people", () => {
    const queue = fakeQueue(ID, 2, NOW);
    const view = hostPageView(event({ status: "live", queue }), NOW);
    expect(view.action).toEqual({ kind: "serveNext", label: "Serve next" });
    expect(view.nowServing).toEqual(queue[0]);
    expect(view.body).toBe("1 group behind them.");
    expect(view.canRemove).toBe(true);
    expect(view.stats.find((s) => s.label === "Est. wait")?.value).toBe("–");
  });

  it("live with nobody left: nothing to serve", () => {
    const view = hostPageView(event({ status: "live" }), NOW);
    expect(view).toMatchObject({ headline: "Nobody waiting", action: null, nowServing: null });
  });
});
