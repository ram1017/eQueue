import { afterEach, describe, expect, it, vi } from "vitest";
import { createApi } from "./client";

const ME = { id: "0190a8c0-0000-7000-8000-000000000001", name: "Asha", verified: true, notifyEmail: "asha@example.com" };

function setup(answer: () => Response | Promise<Response>, token: string | null = null) {
  const onTokenRefused = vi.fn();
  const fetchFn = vi.fn((_url: string, _init: RequestInit) => Promise.resolve().then(answer));
  const api = createApi({ baseUrl: () => "http://pc:3000/api", getToken: () => token, onTokenRefused, fetchFn });
  const sent = () => {
    const [url, init] = fetchFn.mock.calls[0]!;
    return { url, method: init.method, headers: init.headers as Record<string, string>, body: init.body, credentials: init.credentials };
  };
  return { api, sent, onTokenRefused };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("api client", () => {
  afterEach(() => vi.useRealTimers());

  it("verifies a code on the app's own route and returns the token", async () => {
    const { api, sent } = setup(() => json(200, { token: "t1", me: ME }));
    await expect(api.verifyOtp("asha@example.com", "123456")).resolves.toEqual({ token: "t1", me: ME });
    expect(sent()).toMatchObject({ url: "http://pc:3000/api/auth/app/verify", method: "POST" });
    expect(JSON.parse(sent().body as string)).toEqual({ email: "asha@example.com", code: "123456" });
  });

  it("sends the token when signed in, and never cookies", async () => {
    const { api, sent } = setup(() => json(200, ME), "t1");
    await api.getMe();
    expect(sent().headers.authorization).toBe("Bearer t1");
    expect(sent().credentials).toBe("omit");
  });

  it("sends no authorization header when signed out", async () => {
    const { api, sent } = setup(() => json(200, { resendAfterSec: 30, expiresInSec: 300 }));
    await api.sendOtp("asha@example.com");
    expect(sent().headers).not.toHaveProperty("authorization");
  });

  it("reports a refused token, naming the token that was sent", async () => {
    const { api, onTokenRefused } = setup(() => json(401, { statusCode: 401, code: "UNAUTHENTICATED", message: "no" }), "old");
    await expect(api.getMe()).rejects.toMatchObject({ status: 401 });
    expect(onTokenRefused).toHaveBeenCalledWith("old");
  });

  it("a wrong code is not a refused token", async () => {
    const { api, onTokenRefused } = setup(() => json(401, { statusCode: 401, code: "OTP_INVALID", message: "no", triesLeft: 4 }));
    await expect(api.verifyOtp("asha@example.com", "000000")).rejects.toMatchObject({ code: "OTP_INVALID", body: { triesLeft: 4 } });
    expect(onTokenRefused).not.toHaveBeenCalled();
  });

  it("turns a failed connection into NETWORK", async () => {
    const { api } = setup(() => Promise.reject(new TypeError("Network request failed")));
    await expect(api.getMe()).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("turns an answer that is not ours (a proxy's HTML page) into a readable error", async () => {
    const { api } = setup(() => new Response("<html>Bad gateway</html>", { status: 502 }));
    await expect(api.getMe()).rejects.toMatchObject({ status: 502, code: "ERROR" });
  });

  it("gives up after 15 seconds instead of hanging", async () => {
    vi.useFakeTimers();
    const fetchFn = (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))));
    const api = createApi({ baseUrl: () => "http://pc", getToken: () => null, onTokenRefused: vi.fn(), fetchFn });
    const result = expect(api.getMe()).rejects.toMatchObject({ code: "NETWORK" });
    await vi.advanceTimersByTimeAsync(15_000);
    await result;
  });

  it("asks for the bookings of one tab, and for suggestions", async () => {
    const bookings = setup(() => json(200, []), "t1");
    await expect(bookings.api.getMyBookings("upcoming")).resolves.toEqual([]);
    expect(bookings.sent()).toMatchObject({ url: "http://pc:3000/api/me/bookings?tab=upcoming", method: "GET" });
    const discover = setup(() => json(200, []), "t1");
    await expect(discover.api.getDiscoverEvents()).resolves.toEqual([]);
    expect(discover.sent().url).toBe("http://pc:3000/api/events/discover");
  });

  it("rounds the location to about 1 km before it leaves the phone", async () => {
    const { api, sent } = setup(() => json(200, []), "t1");
    await api.getDiscoverEvents({ lat: 8.522261, lng: 76.936638 });
    expect(sent().url).toBe("http://pc:3000/api/events/discover?lat=8.52&lng=76.94");
  });

  it("logs out with an empty answer", async () => {
    const { api, sent } = setup(() => new Response(null, { status: 204 }), "t1");
    await expect(api.logout()).resolves.toBeUndefined();
    expect(sent()).toMatchObject({ url: "http://pc:3000/api/auth/logout", method: "POST" });
  });
});
