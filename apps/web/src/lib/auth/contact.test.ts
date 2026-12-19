import { describe, expect, it } from "vitest";
import { contactDisplay, contactHint, contactParam, parseContact } from "./contact";

const phone = parseContact("+91 98765 43210")!;
const email = parseContact(" Asha@Example.com ")!;

describe("contactParam", () => {
  it("carries the 10 digits of a phone and the lower-cased email", () => {
    expect(contactParam(phone)).toBe("9876543210");
    expect(contactParam(email)).toBe("asha@example.com");
  });

  it("round-trips through parseContact", () => {
    expect(parseContact(contactParam(phone))).toEqual(phone);
    expect(parseContact(contactParam(email))).toEqual(email);
  });
});

describe("contactDisplay", () => {
  it("masks a phone", () => {
    expect(contactDisplay(phone)).toBe("+91 98••• ••210");
  });

  it("shows an email whole", () => {
    expect(contactDisplay(email)).toBe("asha@example.com");
  });
});

describe("contactHint", () => {
  it("talks about email once there is an @", () => {
    expect(contactHint("asha@")).toBe("Enter a valid email address.");
  });

  it("offers both otherwise", () => {
    expect(contactHint("98765")).toBe("Enter a 10-digit mobile number or an email address.");
  });
});
