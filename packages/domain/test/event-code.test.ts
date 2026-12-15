import { describe, expect, it } from "vitest";
import {
  EVENT_CODE_LENGTH,
  EVENT_CODE_PATTERN,
  isEventCode,
  normalizeEventCode,
} from "../src/event-code.ts";

describe("normalizeEventCode", () => {
  it("uppercases and drops anything that is not a letter or digit", () => {
    expect(normalizeEventCode("xd3-t2j")).toBe("XD3T2J");
    expect(normalizeEventCode("  k9 p4 qa ")).toBe("K9P4QA");
  });

  it("cuts the value at the code length", () => {
    expect(normalizeEventCode("abcdefgh")).toBe("ABCDEF");
    expect(normalizeEventCode("abcdefgh")).toHaveLength(EVENT_CODE_LENGTH);
  });

  it("returns an empty string for input with no usable characters", () => {
    expect(normalizeEventCode("--  !!")).toBe("");
  });
});

describe("isEventCode", () => {
  it("accepts a complete code", () => {
    expect(isEventCode("XD3T2J")).toBe(true);
  });

  it("rejects short, long, lowercase and symbol input", () => {
    expect(isEventCode("XD3T2")).toBe(false);
    expect(isEventCode("XD3T2JK")).toBe(false);
    expect(isEventCode("xd3t2j")).toBe(false);
    expect(isEventCode("XD3-2J")).toBe(false);
  });

  it("keeps the pattern and the length constant in step", () => {
    expect(EVENT_CODE_PATTERN.source).toContain(`{${EVENT_CODE_LENGTH}}`);
  });
});
