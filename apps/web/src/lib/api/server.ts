import { cookies } from "next/headers";
import { networkError, toApiError } from "./errors";

/** Where server components reach the API directly (not through the /api rewrite). */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

/**
 * GET from server components, forwarding the visitor's cookies so the API sees their session.
 * Never cached: answers are per person. Resolves to the JSON body; throws `ApiRequestError` otherwise.
 */
export async function serverGet(path: string): Promise<unknown> {
  const cookieHeader = (await cookies()).toString();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { accept: "application/json", cookie: cookieHeader },
      cache: "no-store",
    });
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await toApiError(response);
  return response.json();
}
