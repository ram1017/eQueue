import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, JoinRefused } from "./errors";

// joinQueue talks to the API through serverSend; here it answers with the API's error shapes.
const serverSend = vi.fn();
vi.mock("./server", () => ({ serverSend: (...args: unknown[]) => serverSend(...args), serverGet: vi.fn() }));

const { joinQueue } = await import("./index");

const refuse = (status: number, code: string, extra: Record<string, unknown> = {}) =>
  new ApiRequestError(status, { statusCode: status, code, message: `API says ${code}`, ...extra });

beforeEach(() => serverSend.mockReset());

describe("joinQueue", () => {
  it("posts the party size to the event's code", async () => {
    serverSend.mockRejectedValueOnce(refuse(409, "EVENT_NOT_OPEN"));
    await joinQueue("K7P2QX", { partySize: 2 }).catch(() => undefined);
    expect(serverSend).toHaveBeenCalledWith("POST", "/events/by-code/K7P2QX/bookings", { partySize: 2 });
  });

  it("turns refusals into words, and keeps the booking of someone already in line", async () => {
    serverSend.mockRejectedValueOnce(refuse(409, "EVENT_NOT_OPEN"));
    await expect(joinQueue("K7P2QX", { partySize: 1 })).rejects.toMatchObject({ message: "This queue is not open.", bookingId: null });

    const bookingId = "0193f3a0-0000-7000-8000-000000000001";
    serverSend.mockRejectedValueOnce(refuse(409, "ALREADY_IN_QUEUE", { bookingId }));
    await expect(joinQueue("K7P2QX", { partySize: 1 })).rejects.toMatchObject({ bookingId });

    serverSend.mockRejectedValueOnce(refuse(422, "PARTY_TOO_LARGE"));
    await expect(joinQueue("K7P2QX", { partySize: 9 })).rejects.toEqual(new JoinRefused("API says PARTY_TOO_LARGE"));
  });

  it("lets other failures through as they are", async () => {
    const down = refuse(503, "ERROR");
    serverSend.mockRejectedValueOnce(down);
    await expect(joinQueue("K7P2QX", { partySize: 1 })).rejects.toBe(down);
  });
});
