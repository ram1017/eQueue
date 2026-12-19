import { describe, expect, it } from "vitest";
import { generateOtp, OTP_LENGTH, OTP_PATTERN } from "../src/otp.js";

describe("generateOtp", () => {
  it("asks for a number below 10^6", () => {
    let asked = 0;
    generateOtp((max) => {
      asked = max;
      return 0;
    });
    expect(asked).toBe(10 ** OTP_LENGTH);
  });

  it.each([
    [0, "000000"],
    [42, "000042"],
    [999_999, "999999"],
  ])("pads %i to six digits: %s", (n, expected) => {
    const code = generateOtp(() => n);
    expect(code).toBe(expected);
    expect(code).toMatch(OTP_PATTERN);
  });
});
