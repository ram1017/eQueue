import type { HostEvent } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { fakeQueue } from "@/test/fixtures";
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
  served: 0,
  noShows: 0,
  paceMinutes: null,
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

  it("queued: offers Start event and Close, shows the queue (removable) and stays live", () => {
    const queue = fakeQueue(ID, 3, NOW);
    const people = queue.reduce((n, e) => n + e.partySize, 0);
    const view = hostPageView(event({ status: "open", queue, inQueue: people, minPerPerson: 4, paceMinutes: 4 }), NOW);
    expect(view.action?.kind).toBe("start");
    expect(view.secondary.map((a) => a.kind)).toEqual(["close"]);
    expect(view.secondary[0]?.confirm?.body).toMatch(/loses their place/);
    expect(view).toMatchObject({ showQueue: true, canRemove: true, live: true, nowServing: null });
    expect(view.stats).toEqual([
      { label: "Waiting", value: String(people) },
      { label: "Served", value: "0" },
      { label: "Avg / person", value: "4m" },
      { label: "No-shows", value: "0" },
    ]);
  });

  it("live: shows the party being served, offers Next, No-show, Pause and Close", () => {
    const queue = fakeQueue(ID, 2, NOW);
    const nowServing = { bookingId: ID, name: "Asha", partySize: 2, joinedAt: queue[0]!.joinedAt, calledAt: "2026-12-14T09:30:00.000Z", admitted: [] };
    const view = hostPageView(event({ status: "live", queue, nowServing, inQueue: 5, served: 7, noShows: 1, paceMinutes: 2.437 }), NOW);
    expect(view.action).toEqual({ kind: "serveNext", label: "Next" });
    expect(view.secondary.map((a) => a.kind)).toEqual(["noShow", "pause", "close"]);
    expect(view.headline).toBe("Now serving");
    expect(view.nowServing).toEqual(nowServing);
    expect(view.body).toBe("3 people waiting. Press Next when they are done.");
    expect(view.canRemove).toBe(true);
    expect(view.stats.slice(1)).toEqual([
      { label: "Served", value: "7" },
      { label: "Avg / person", value: "2.4m" },
      { label: "No-shows", value: "1" },
    ]);
  });

  it("live: one button per person of the party being served, and what Next will do", () => {
    const serving = (admitted: number[], partySize = 3) =>
      hostPageView(
        event({
          status: "live",
          inQueue: 4 + partySize - admitted.length,
          nowServing: { bookingId: ID, name: "Vivek", partySize, joinedAt: "2026-12-14T09:00:00.000Z", calledAt: "2026-12-14T09:30:00.000Z", admitted },
        }),
        NOW,
      );
    const none = serving([]);
    expect(none.admit).toEqual({
      people: [1, 2, 3].map((number) => ({ number, admitted: false })),
      note: "Tick each person as they come in.",
    });
    expect(none.body).toBe("4 people waiting. Press Next when they are done.");

    const some = serving([3, 1]);
    expect(some.admit?.people.map((person) => person.admitted)).toEqual([true, false, true]);
    expect(some.admit?.note).toBe("2 of 3 are in. Press Next now and 1 person counts as a no-show.");
    expect(some.body).toBe("4 people waiting.");
    expect(some.secondary.map((a) => a.kind)).toEqual(["pause", "close"]); // no No-show once someone is in

    expect(serving([1, 2, 3]).admit?.note).toBe("Everyone is in. Press Next when you are ready.");
    expect(serving([], 100).admit?.people).toHaveLength(100);
    expect(serving([], 101).admit).toEqual({ people: [], note: "Too many people to tick one by one. Next counts everyone as served." });
    expect(serving([], 1).admit).toBeNull(); // one person: Next is enough
  });

  it("live before the first Next: offers to call the first in line", () => {
    const view = hostPageView(event({ status: "live", queue: fakeQueue(ID, 1, NOW), inQueue: 1, nowServing: null }), NOW);
    expect(view).toMatchObject({ headline: "Ready to call", action: { kind: "serveNext", label: "Next" }, nowServing: null });
    expect(view.body).toBe("1 person waiting. Press Next to call the first one.");
  });

  it("live, last party being served: Next finishes them", () => {
    const nowServing = { bookingId: ID, name: "Asha", partySize: 1, joinedAt: "2026-12-14T09:00:00.000Z", calledAt: "2026-12-14T09:30:00.000Z", admitted: [] };
    const view = hostPageView(event({ status: "live", nowServing, inQueue: 1 }), NOW);
    expect(view.action?.kind).toBe("serveNext");
    expect(view.body).toBe("Nobody else is waiting. Press Next when they are done.");
  });

  it("live with nobody left: nothing to serve", () => {
    const view = hostPageView(event({ status: "live" }), NOW);
    expect(view).toMatchObject({ headline: "Nobody waiting", action: null, nowServing: null });
  });

  it("paused: shows who is being served, offers Resume and Close, no Next or No-show", () => {
    const nowServing = { bookingId: ID, name: "Asha", partySize: 1, joinedAt: "2026-12-14T09:00:00.000Z", calledAt: "2026-12-14T09:30:00.000Z", admitted: [] };
    const view = hostPageView(event({ status: "paused", queue: fakeQueue(ID, 1, NOW), inQueue: 2, nowServing }), NOW);
    expect(view).toMatchObject({ headline: "Paused", action: { kind: "resume", label: "Resume" }, nowServing, admit: null });
    expect(view.secondary.map((a) => a.kind)).toEqual(["close"]);
  });

  it("saved: Close cancels the event; closed: read only with the final counts", () => {
    const saved = hostPageView(event({ status: "scheduled" }), NOW);
    expect(saved.secondary).toMatchObject([{ kind: "close", confirm: { body: expect.stringMatching(/cancelled/) } }]);
    const closed = hostPageView(event({ status: "closed", served: 12, noShows: 2 }), NOW);
    expect(closed).toMatchObject({ action: null, secondary: [], live: false, showQueue: false });
    expect(closed.stats.map((s) => s.label)).toEqual(["Served", "Avg / person", "No-shows"]);
  });
});
