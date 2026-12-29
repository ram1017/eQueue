import { beforeEach, describe, expect, it, vi } from "vitest";

// Server actions call the API from the Next server, so the API would see the server's IP for every visitor and the
// per-network limits would count everyone together. serverSend/serverGet pass the visitor's IP on, like /api does.
const incoming = new Headers();
vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "sid=abc" }),
  headers: async () => incoming,
}));
const fetchMock = vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
vi.stubGlobal("fetch", fetchMock);

const { serverGet, serverSend } = await import("./server");
const sentHeaders = () => (fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1].headers as Record<string, string>;

beforeEach(() => {
  fetchMock.mockClear();
  incoming.delete("x-forwarded-for");
});

describe("server calls to the API", () => {
  it("pass on the visitor's IP: the last X-Forwarded-For entry, which the visitor cannot forge", async () => {
    incoming.set("x-forwarded-for", "6.6.6.6, 203.0.113.9");
    await serverSend("POST", "/events/by-code/K7P2QX/bookings", { partySize: 1 });
    expect(sentHeaders()).toMatchObject({ cookie: "sid=abc", "x-forwarded-for": "203.0.113.9" });
  });

  it("send no X-Forwarded-For when Next has none", async () => {
    await serverGet("/me");
    expect(sentHeaders()).not.toHaveProperty("x-forwarded-for");
  });
});
