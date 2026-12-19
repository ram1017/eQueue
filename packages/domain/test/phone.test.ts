import { describe, expect, it } from "vitest";
import { cleanPhone, isValidPhone, redactPhone, toE164 } from "../src/phone.js";

describe("cleanPhone", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["98765 43210", "9876543210"],
    ["+91 98765-43210", "9876543210"],
    ["919876543210", "9876543210"],
    ["09876543210", "9876543210"],
    ["98765432109999", "9876543210"],
    ["abc", ""],
  ])("%s -> %s", (input, expected) => {
    expect(cleanPhone(input)).toBe(expected);
  });
});

describe("isValidPhone", () => {
  it.each([
    ["9876543210", true],
    ["6000000000", true],
    ["5876543210", false],
    ["987654321", false],
    ["98765432100", false],
    ["", false],
  ])("%s -> %s", (digits, expected) => {
    expect(isValidPhone(digits)).toBe(expected);
  });
});

describe("toE164", () => {
  it("adds the country code to a valid number", () => {
    expect(toE164("9876543210")).toBe("+919876543210");
  });
  it("refuses an invalid one", () => {
    expect(toE164("12345")).toBeNull();
  });
});

describe("redactPhone", () => {
  it("keeps only the country code and the last three digits", () => {
    expect(redactPhone("+919876543210")).toBe("+91•••••••210");
  });
});
