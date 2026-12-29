import { describe, expect, it } from "vitest";
import { EMAIL_MAX_LENGTH, isValidEmail, parseEmail, redactEmail } from "../src/email.ts";

describe("parseEmail", () => {
  it("trims and lower-cases", () => {
    expect(parseEmail("  Asha@Example.COM ")).toBe("asha@example.com");
    expect(parseEmail("a+queue@mail.co.in")).toBe("a+queue@mail.co.in");
  });

  it("refuses what is not an address", () => {
    for (const input of ["", "asha", "asha@", "@example.com", "asha@example", "a sha@example.com", "98765 43210"]) {
      expect(parseEmail(input)).toBeNull();
    }
    expect(isValidEmail(`${"a".repeat(EMAIL_MAX_LENGTH)}@x.io`)).toBe(false);
  });
});

describe("redactEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(redactEmail("asha@gmail.com")).toBe("a•••@gmail.com");
  });
});
