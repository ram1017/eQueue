import { describe, expect, it } from "vitest";
import { qrShape } from "./qr";

describe("qrShape", () => {
  const link = "http://localhost:3000/e/XD3T2J";

  it("draws a square code with modules inside its size", () => {
    const { size, path } = qrShape(link);
    expect(size).toBeGreaterThanOrEqual(21);
    for (const [, x, y] of path.matchAll(/M(\d+) (\d+)/g)) {
      expect(Number(x)).toBeLessThan(size);
      expect(Number(y)).toBeLessThan(size);
    }
  });

  it("has the finder square in the top-left corner", () => {
    const { path } = qrShape(link);
    for (const corner of ["M0 0h", "M6 0h", "M0 6h", "M6 6h"]) expect(path).toContain(corner);
  });

  it("is the same for the same link, different for another", () => {
    expect(qrShape(link)).toEqual(qrShape(link));
    expect(qrShape(link).path).not.toBe(qrShape("http://localhost:3000/e/AB2CD3").path);
  });
});
