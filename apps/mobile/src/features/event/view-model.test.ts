import type { EventPage } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { eventPageView } from "./view-model";

const NOW = Date.UTC(2026, 11, 14, 9, 37);
const page = (over: Partial<EventPage>): EventPage => ({
  id: "00000000-0000-4000-8000-000000000001",
  code: "XD3T2J",
  name: "Evening Aarti",
  venue: "Main Hall",
  startsAt: "2026-12-14T11:30:00.000Z",
  status: "open",
  inQueue: 12,
  estWaitMinutes: 30,
  maxGroupSize: 4,
  notify: false,
  myBookingId: null,
  ...over,
});

describe("eventPageView", () => {
  it("saved: not joinable, offers Notify me, mentions the planned opening", () => {
    const view = eventPageView(page({ status: "scheduled", queueOpensAt: "2026-12-14T10:30:00.000Z" }), NOW);
    expect(view.cta).toEqual({ kind: "notify", on: false });
    expect(view.badge.label).toBe("Not open yet");
    expect(view.status).toBe("The host plans to open the queue today, 4:00 pm.");
  });

  it("queued: join, and says the event has not started (no wait shown)", () => {
    const view = eventPageView(page({ status: "open" }), NOW);
    expect(view.cta).toEqual({ kind: "join", maxGroupSize: 4 });
    expect(view.badge).toEqual({ label: "Queue open", tone: "ok" });
    expect(view.stats).toEqual([
      { label: "Groups in line", value: "12" },
      { label: "Starts", value: "5:00 pm" },
    ]);
  });

  it("live: join, with the current wait, or a dash when it is not known", () => {
    const view = eventPageView(page({ status: "live" }), NOW);
    expect(view.cta.kind).toBe("join");
    expect(view.stats).toContainEqual({ label: "Est. wait", value: "~30 min" });
    expect(eventPageView(page({ status: "live", estWaitMinutes: 0 }), NOW).stats).toContainEqual({ label: "Est. wait", value: "–" });
  });

  it("paused: still joinable, and never called finished", () => {
    const view = eventPageView(page({ status: "paused" }), NOW);
    expect(view.cta.kind).toBe("join");
    expect(view.badge.label).toBe("Paused");
    expect(view.status).toBe("The host paused for a moment. You can still join and keep your place.");
    expect(view.stats).toEqual([
      { label: "Groups in line", value: "12" },
      { label: "Est. wait", value: "–" },
    ]);
  });

  it("one person per booking: counts people, not groups", () => {
    const view = eventPageView(page({ status: "open", maxGroupSize: 1 }), NOW);
    expect(view.stats).toContainEqual({ label: "People in line", value: "12" });
    expect(view.details).toContainEqual({ label: "Group size", value: "One person per booking" });
  });

  it("already in the queue: go to the tracker instead of joining again", () => {
    const id = "00000000-0000-4000-8000-000000000011";
    expect(eventPageView(page({ status: "live", myBookingId: id }), NOW).cta).toEqual({ kind: "joined", bookingId: id });
  });

  it("finished: nothing to do", () => {
    const view = eventPageView(page({ status: "closed" }), NOW);
    expect(view).toMatchObject({ cta: { kind: "closed" }, stats: [], status: "This event has finished." });
  });

  it("lists the details, with the description only when there is one", () => {
    expect(eventPageView(page({}), NOW).details).toEqual([
      { label: "Event starts", value: "Today, 5:00 pm" },
      { label: "Place", value: "Main Hall" },
      { label: "Group size", value: "Up to 4 per booking" },
    ]);
    expect(eventPageView(page({ description: "Bring a lamp." }), NOW).details).toContainEqual({ label: "About", value: "Bring a lamp." });
  });
});
