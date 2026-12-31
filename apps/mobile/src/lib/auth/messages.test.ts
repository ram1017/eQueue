import { describe, expect, it } from "vitest";
import { ApiRequestError, networkError } from "@/lib/api/errors";
import { authErrorMessage } from "./messages";

const apiError = (code: string, extra: Record<string, number> = {}) =>
  new ApiRequestError(400, { statusCode: 400, code, message: `server says ${code}`, ...extra });

describe("authErrorMessage", () => {
  it("counts the tries left", () => {
    expect(authErrorMessage(apiError("OTP_INVALID", { triesLeft: 3 }))).toBe("That code is not right. 3 tries left.");
    expect(authErrorMessage(apiError("OTP_INVALID", { triesLeft: 1 }))).toBe("That code is not right. 1 try left.");
  });

  it("turns a rate limit into minutes", () => {
    expect(authErrorMessage(apiError("RATE_LIMITED", { retryAfterSec: 90 }))).toBe("Too many attempts. Try again in 2 min.");
  });

  it("says how long to wait before a resend", () => {
    expect(authErrorMessage(apiError("RESEND_TOO_SOON", { retryAfterSec: 12 }))).toBe("Wait 12 s before asking for a new code.");
  });

  it("uses the server's message for other codes", () => {
    expect(authErrorMessage(apiError("SEND_FAILED"))).toBe("server says SEND_FAILED");
    expect(authErrorMessage(networkError())).toBe("Can't reach eQueue. Check your connection.");
  });

  it("has a fallback for anything else", () => {
    expect(authErrorMessage(new Error("boom"))).toBe("Something went wrong. Try again.");
  });
});
