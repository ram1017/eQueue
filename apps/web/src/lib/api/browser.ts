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

/** `POST /auth/otp/send` with a phone (10 digits) or an email: the API texts or emails the code. */
export async function sendOtp(contact: string): Promise<SendOtpResponse> {
  return SendOtpResponseSchema.parse(await send("POST", "/auth/otp/send", { contact }));
}

/** `POST /auth/otp/verify`. On success the API has set the session cookie. */
export async function verifyOtp(contact: string, code: string): Promise<Me> {
  return MeSchema.parse(await send("POST", "/auth/otp/verify", { contact, code }));
}

/** `PUT /me` */
export async function updateMyName(name: string): Promise<Me> {
  return MeSchema.parse(await send("PUT", "/me", { name }));
}

/** `PUT /me/notify-email`: where alerts ("the queue is open") are emailed. */
export async function updateNotifyEmail(email: string): Promise<Me> {
  return MeSchema.parse(await send("PUT", "/me/notify-email", { email }));
}

/** `POST /auth/logout`: ends the session and clears the cookie. */
export async function logout(): Promise<void> {
  await send("POST", "/auth/logout");
}
