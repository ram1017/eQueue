import { describe, expect, it } from "vitest";
import { softDisc } from "./soft-disc";

describe("softDisc", () => {
  const { size, stops } = softDisc(112, 40);

  it("is full in the middle, half at the disc's edge and gone at its reach", () => {
    expect(size).toBe(232);
    expect(stops[0]!.opacity).toBe(1);
    expect(stops.find((stop) => stop.opacity === 0.5)!.offset).toBeCloseTo(112 / 232);
    expect(stops.at(-1)).toEqual({ offset: 1, opacity: 0 });
  });

  it("only ever fades outwards", () => {
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i]!.offset).toBeGreaterThanOrEqual(stops[i - 1]!.offset);
      expect(stops[i]!.opacity).toBeLessThan(stops[i - 1]!.opacity);
    }
  });

  it("keeps offsets valid when the blur is wider than the disc", () => {
    expect(softDisc(10, 40).stops.every((stop) => stop.offset >= 0 && stop.offset <= 1)).toBe(true);
  });
});
