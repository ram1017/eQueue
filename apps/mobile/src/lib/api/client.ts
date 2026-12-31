import {
  type AppSession,
  AppSessionSchema,
  type BookingSummary,
  type BookingTab,
  type DiscoverEvent,
  DiscoverListSchema,
  type Me,
  MeSchema,
  MyBookingsResponseSchema,
  type SendOtpResponse,
  SendOtpResponseSchema,
} from "@equeue/contracts";
import { networkError, toApiError } from "./errors";

/** A phone on the wrong Wi-Fi can wait a minute for an answer that never comes; give up sooner and say so. */
const TIMEOUT_MS = 15_000;

type ClientOptions = {
  /** Read on each call, so a missing setting is an error on the screen, not a crash at startup. */
  baseUrl: () => string;
  getToken: () => string | null;
  /** The API answered 401 to this token: it ran out or was signed out. */
  onTokenRefused: (token: string) => void;
  fetchFn?: (url: string, init: RequestInit) => Promise<Response>;
};

/** Calls to the API, signed in with the session's bearer token. */
export function createApi({ baseUrl, getToken, onTokenRefused, fetchFn = fetch }: ClientOptions) {
  async function send(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<unknown> {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const url = `${baseUrl()}${path}`;

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchFn(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // React Native keeps cookies by itself; the token is this app's only sign-in.
        credentials: "omit",
        signal: abort.signal,
      });
    } catch {
      // For the Expo terminal: in development this is nearly always a stopped server.
      if (process.env.NODE_ENV === "development") console.warn(`No answer from ${url}. Is "pnpm dev" running?`);
      throw networkError();
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 401 && token) onTokenRefused(token);
    if (!response.ok) throw await toApiError(response);
    return response.status === 204 ? null : response.json();
  }

  return {
    /** `POST /auth/otp/send`: the API emails a sign-in code. */
    sendOtp: async (email: string): Promise<SendOtpResponse> =>
      SendOtpResponseSchema.parse(await send("POST", "/auth/otp/send", { email })),
    /** `POST /auth/app/verify`: the app's own route, which answers with a token instead of a cookie. */
    verifyOtp: async (email: string, code: string): Promise<AppSession> =>
      AppSessionSchema.parse(await send("POST", "/auth/app/verify", { email, code })),
    getMe: async (): Promise<Me> => MeSchema.parse(await send("GET", "/me")),
    updateMyName: async (name: string): Promise<Me> => MeSchema.parse(await send("PUT", "/me", { name })),
    /** `GET /me/bookings?tab=`: upcoming (still in line) or past. */
    getMyBookings: async (tab: BookingTab): Promise<BookingSummary[]> =>
      MyBookingsResponseSchema.parse(await send("GET", `/me/bookings?tab=${tab}`)),
    /**
     * `GET /events/discover`: trending and opening soon, plus nearby ones when given a location. It is rounded to 2
     * decimals (about 1 km) before it leaves the phone, and the API never stores it.
     */
    getDiscoverEvents: async (near?: { lat: number; lng: number }): Promise<DiscoverEvent[]> => {
      const round = (value: number) => Math.round(value * 100) / 100;
      const query = near ? `?lat=${round(near.lat)}&lng=${round(near.lng)}` : "";
      return DiscoverListSchema.parse(await send("GET", `/events/discover${query}`));
    },
    /** `POST /auth/logout`: ends this phone's session on the server. */
    logout: async (): Promise<void> => {
      await send("POST", "/auth/logout");
    },
  };
}
