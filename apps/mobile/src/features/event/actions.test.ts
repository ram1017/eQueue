import { describe, expect, it } from "vitest";
import { ApiRequestError, networkError } from "@/lib/api/errors";
import { joinResult, notifyErrorMessage } from "./actions";

const BOOKING = "0193f3a0-0000-7000-8000-000000000001";
const refused = (code: string, extra: Record<string, unknown> = {}) =>
  Promise.reject(new ApiRequestError(409, { statusCode: 409, code, message: `API says ${code}`, ...extra }));

describe("joinResult", () => {
  it("gives the new booking", async () => {
    await expect(joinResult(Promise.resolve({ id: BOOKING }))).resolves.toEqual({ bookingId: BOOKING, isNew: true });
  });

  it("opens the place of someone who was already in this queue", async () => {
    await expect(joinResult(refused("ALREADY_IN_QUEUE", { bookingId: BOOKING }))).resolves.toEqual({ bookingId: BOOKING, isNew: false });
  });

  it.each([
    ["EVENT_NOT_OPEN", "This queue is not open."],
    ["EVENT_NOT_FOUND", "This event no longer exists."],
    ["RATE_LIMITED", "Too many tries. Wait a little and try again."],
    ["ALREADY_IN_QUEUE", "You are already in this queue."],
    // Worded by the API, with the event's own limit.
    ["PARTY_TOO_LARGE", "API says PARTY_TOO_LARGE"],
    ["ERROR", "Could not join. Check your connection and try again."],
  ])("says why when refused: %s", async (code, error) => {
    await expect(joinResult(refused(code))).resolves.toEqual({ error });
  });

  it("asks to check the connection when nothing answered", async () => {
    await expect(joinResult(Promise.reject(networkError()))).resolves.toEqual({ error: "Could not join. Check your connection and try again." });
  });
});

describe("notifyErrorMessage", () => {
  it("asks for an alert email when there is none, otherwise to try again", () => {
    const noEmail = new ApiRequestError(409, { statusCode: 409, code: "NOTIFY_EMAIL_REQUIRED", message: "no" });
    expect(notifyErrorMessage(noEmail)).toBe("Add an alert email on your profile first.");
    expect(notifyErrorMessage(networkError())).toBe("Could not save that. Try again.");
  });
});
