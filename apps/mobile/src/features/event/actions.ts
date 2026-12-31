import type { BookingSummary } from "@equeue/contracts";
import { ApiRequestError } from "@/lib/api/errors";

// The same words as the web's joinQueue and event actions: apps cannot import each other.

const JOIN_REFUSALS: Record<string, string> = {
  EVENT_NOT_FOUND: "This event no longer exists.",
  EVENT_NOT_OPEN: "This queue is not open.",
  ALREADY_IN_QUEUE: "You are already in this queue.",
  RATE_LIMITED: "Too many tries. Wait a little and try again.",
};

export type JoinResult = { bookingId: string; /** False when they were in this queue already. */ isNew: boolean } | { error: string };

/** What a join came to: a place to open, or words the person can act on. */
export async function joinResult(joining: Promise<Pick<BookingSummary, "id">>): Promise<JoinResult> {
  try {
    return { bookingId: (await joining).id, isNew: true };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.code === "ALREADY_IN_QUEUE" && typeof error.body.bookingId === "string") return { bookingId: error.body.bookingId, isNew: false };
      // The API words "group too big" with the event's own limit.
      if (error.code === "PARTY_TOO_LARGE") return { error: error.message };
      const words = JOIN_REFUSALS[error.code];
      if (words) return { error: words };
    }
    return { error: "Could not join. Check your connection and try again." };
  }
}

export function notifyErrorMessage(error: unknown): string {
  // Only an old phone-only account has no email to send the alert to.
  if (error instanceof ApiRequestError && error.code === "NOTIFY_EMAIL_REQUIRED") return "Add an alert email on your profile first.";
  return "Could not save that. Try again.";
}
