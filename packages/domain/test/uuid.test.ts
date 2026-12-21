import { describe, expect, it } from "vitest";
import { uuidv7 } from "../src/uuid.ts";

const ZEROS = new Uint8Array(10);
const ONES = new Uint8Array(10).fill(0xff);

describe("uuidv7", () => {
  it("is a version 7 UUID with the RFC variant", () => {
    const id = uuidv7(Date.UTC(2026, 11, 21), ONES);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("starts with the time, so later ids sort after earlier ones", () => {
    expect(uuidv7(0x0123456789ab, ZEROS).startsWith("01234567-89ab-7")).toBe(true);
    const earlier = uuidv7(Date.UTC(2026, 11, 21, 9, 0, 0, 1), ONES);
    const later = uuidv7(Date.UTC(2026, 11, 21, 9, 0, 0, 2), ZEROS);
    expect(earlier < later).toBe(true);
  });

  it("refuses too few random bytes", () => {
    expect(() => uuidv7(0, new Uint8Array(9))).toThrow();
  });
});
