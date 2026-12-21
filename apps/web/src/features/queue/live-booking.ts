import { type BookingSummary, BookingSummarySchema } from "@equeue/contracts";

/** Longest wait between reconnection attempts. */
export const MAX_RETRY_MS = 30_000;

/**
 * The booking after one live message: the message's booking when it is a valid summary of the same booking,
 * otherwise the current one (a bad message must not blank the screen).
 */
export function readLiveBooking(current: BookingSummary, data: string): BookingSummary {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return current;
  }
  const parsed = BookingSummarySchema.safeParse(json);
  return parsed.success && parsed.data.id === current.id ? parsed.data : current;
}

/** Wait before reconnection attempt `attempt` (0 = first): 1 s, 2 s, 4 s… up to 30 s, so a down API is not hammered. */
export function retryDelayMs(attempt: number): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** Math.max(0, attempt));
}
