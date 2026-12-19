import { describe, expect, it } from "vitest";
import { EMAIL_MAX_LENGTH, isValidContact, parseContact, redactContact } from "../src/contact.js";

describe("parseContact", () => {
  it.each(["9876543210", " 98765 43210 ", "+91 98765-43210", "919876543210", "09876543210", "(98765) 43210"])(
    "reads %j as the phone +919876543210",
    (input) => {
      expect(parseContact(input)).toEqual({ channel: "phone", address: "+919876543210" });
    },
  );

  it.each(["", "12345", "5876543210", "98765432101", "9876543210123", "98765abc10", "+1 415 555 0100"])(
    "refuses %j as a phone",
    (input) => {
      expect(parseContact(input)).toBeNull();
    },
  );

  it("reads an email, trimmed and lower-cased", () => {
    expect(parseContact("  Asha.K+queue@Example.COM ")).toEqual({ channel: "email", address: "asha.k+queue@example.com" });
  });

  it.each(["asha@", "@example.com", "asha@example", "as ha@example.com", "a@b@c.com", "asha@example."])(
    "refuses %j as an email",
    (input) => {
      expect(parseContact(input)).toBeNull();
    },
  );

  it("refuses an email over the length limit", () => {
    const local = "a".repeat(EMAIL_MAX_LENGTH);
    expect(isValidContact(`${local}@example.com`)).toBe(false);
  });
});

describe("redactContact", () => {
  it("hides most of a phone", () => {
    expect(redactContact({ channel: "phone", address: "+919876543210" })).toBe("+91•••••••210");
  });

  it("keeps the first letter and the domain of an email", () => {
    expect(redactContact({ channel: "email", address: "asha@gmail.com" })).toBe("a•••@gmail.com");
  });
});
