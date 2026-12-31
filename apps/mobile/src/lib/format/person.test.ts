import { describe, expect, it } from "vitest";
import { firstName, getInitials } from "./person";

describe("firstName", () => {
  it("returns the first word", () => {
    expect(firstName("Alex Kumar")).toBe("Alex");
    expect(firstName("  Priya  ")).toBe("Priya");
  });
});

describe("getInitials", () => {
  it("uses the first and last word", () => {
    expect(getInitials("Alex Kumar")).toBe("AK");
    expect(getInitials("Anna Maria Lopez")).toBe("AL");
  });

  it("handles a single name and extra spaces", () => {
    expect(getInitials("alex")).toBe("A");
    expect(getInitials("  alex   kumar ")).toBe("AK");
  });
});
