import {
  type Me,
  MeSchema,
  type SendOtpResponse,
  SendOtpResponseSchema,
} from "@equeue/contracts";
import { networkError, toApiError } from "./errors";

/**
 * Calls from client components. They go to `/api/*` on the web app's own origin, which next.config.ts rewrites to
 * the API, so the session cookie is first-party and the browser sends it by itself.
 */
async function send(method: "POST" | "PUT", path: string, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? null : response.json();
}

/** `POST /auth/otp/send` with the 10 digits. */
export async function sendOtp(phone: string): Promise<SendOtpResponse> {
  return SendOtpResponseSchema.parse(await send("POST", "/auth/otp/send", { phone }));
}

/** `POST /auth/otp/verify`. On success the API has set the session cookie. */
export async function verifyOtp(phone: string, code: string): Promise<Me> {
  return MeSchema.parse(await send("POST", "/auth/otp/verify", { phone, code }));
}

/** `PUT /me` */
export async function updateMyName(name: string): Promise<Me> {
  return MeSchema.parse(await send("PUT", "/me", { name }));
}

/** `POST /auth/logout`: ends the session and clears the cookie. */
export async function logout(): Promise<void> {
  await send("POST", "/auth/logout");
}
