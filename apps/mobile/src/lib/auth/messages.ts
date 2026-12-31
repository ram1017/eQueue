import { ApiRequestError } from "@/lib/api/errors";

// The same as the web's lib/auth/messages.ts: apps cannot import each other.

/** What to tell the person when a sign-in step fails, from the API's error code. */
export function authErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return "Something went wrong. Try again.";
  const { triesLeft, retryAfterSec } = error.body;
  switch (error.code) {
    case "OTP_INVALID":
      return triesLeft ? `That code is not right. ${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left.` : "That code is not right.";
    case "OTP_EXPIRED":
      return "This code has expired. Ask for a new one.";
    case "OTP_TOO_MANY_TRIES":
      return "Too many wrong codes. Ask for a new one.";
    case "RESEND_TOO_SOON":
      return retryAfterSec ? `Wait ${retryAfterSec} s before asking for a new code.` : "Wait a moment before asking again.";
    case "RATE_LIMITED":
      return retryAfterSec
        ? `Too many attempts. Try again in ${Math.ceil(retryAfterSec / 60)} min.`
        : "Too many attempts. Try again later.";
    default:
      return error.message;
  }
}
