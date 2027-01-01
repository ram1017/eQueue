import type { BookingSummary } from "@equeue/contracts";
import { describe, expect, it, vi } from "vitest";
import { createLiveBooking, readLiveBooking } from "./live-booking";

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
const served: BookingSummary = { ...booking, status: "served", ahead: null, etaMinutes: null, aheadAtJoin: null, arriveBy: null };

describe("readLiveBooking", () => {
  it("takes the new numbers of the same booking", () => {
    const next = { ...booking, ahead: 3, etaMinutes: 9 };
    expect(readLiveBooking(booking, JSON.stringify(next))).toEqual(next);
  });

  it("keeps the current booking for broken JSON, a wrong shape, or another booking", () => {
    expect(readLiveBooking(booking, "{not json")).toBe(booking);
    expect(readLiveBooking(booking, JSON.stringify({ ahead: 1 }))).toBe(booking);
    const other = { ...booking, id: "00000000-0000-4000-8000-000000000002" };
    expect(readLiveBooking(booking, JSON.stringify(other))).toBe(booking);
  });
});

describe("createLiveBooking", () => {
  function setup(initial = booking) {
    let send = (_event: string, _data: unknown) => {};
    let end = () => {};
    const openStream = vi.fn(
      async (_id: string, _signal: AbortSignal) =>
        new ReadableStream<Uint8Array>({
          start(controller) {
            send = (event, data) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            end = () => controller.close();
          },
        }),
    );
    const live = createLiveBooking(initial, openStream);
    return { live, openStream, send: (event: string, data: unknown) => send(event, data), end: () => end() };
  }

  it("shows the booking it was given, then each change", async () => {
    const { live, openStream, send } = setup();
    const listener = vi.fn();
    live.subscribe(listener);
    live.open();
    expect(live.get()).toEqual({ booking, connected: true });
    await vi.waitFor(() => expect(openStream).toHaveBeenCalledWith(booking.id, expect.any(AbortSignal)));
    send("booking", { ...booking, ahead: 3 });
    await vi.waitFor(() => expect(live.get().booking.ahead).toBe(3));
    expect(listener).toHaveBeenCalled();
    live.close();
  });

  it("ignores pings and events it does not know", async () => {
    const { live, send } = setup();
    live.open();
    await Promise.resolve();
    send("ping", "");
    send("other", { ...booking, ahead: 0 });
    send("booking", { ...booking, ahead: 2 });
    await vi.waitFor(() => expect(live.get().booking.ahead).toBe(2));
    live.close();
  });

  it("says when the connection is lost, and keeps the last numbers", async () => {
    const { live, send, end } = setup();
    live.open();
    await Promise.resolve();
    send("booking", { ...booking, ahead: 3 });
    end();
    await vi.waitFor(() => expect(live.get()).toMatchObject({ connected: false, booking: { ahead: 3 } }));
    live.close();
  });

  it("stops for good once the booking is finished", async () => {
    const { live, openStream, send } = setup();
    live.open();
    await Promise.resolve();
    send("booking", served);
    await vi.waitFor(() => expect(live.get()).toEqual({ booking: served, connected: true }));
    expect(openStream.mock.calls[0]![1].aborted).toBe(true);
    live.open();
    expect(openStream).toHaveBeenCalledTimes(1);
  });

  it("never connects for a booking that was already finished", () => {
    const { live, openStream } = setup(served);
    live.open();
    expect(openStream).not.toHaveBeenCalled();
  });
});
