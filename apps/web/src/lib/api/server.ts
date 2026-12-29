import { cookies, headers } from "next/headers";
import { lastForwardedFor } from "./client-ip";
import { networkError, toApiError } from "./errors";

/** Where server components reach the API directly (not through the /api rewrite). */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

/**
 * GET from server components, forwarding the visitor's cookies so the API sees their session.
 * Never cached: answers are per person. Resolves to the JSON body; throws `ApiRequestError` otherwise.
 */
export function serverGet(path: string): Promise<unknown> {
  return call("GET", path);
}

/**
 * POST, PUT or DELETE from server actions, with the visitor's cookies. Next has already checked the action came from this
 * site; the API's own cross-site check lets server-to-server calls through (they send no Origin header).
 */
export function serverSend(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<unknown> {
  return call(method, path, body);
}

async function call(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<unknown> {
  const cookieHeader = (await cookies()).toString();
  // The visitor's IP, for the API's per-network rate limits (the same rule as the /api proxy in src/proxy.ts).
  const clientIp = lastForwardedFor((await headers()).get("x-forwarded-for"));
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        accept: "application/json",
        cookie: cookieHeader,
        ...(clientIp && { "x-forwarded-for": clientIp }),
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? null : response.json();
}
