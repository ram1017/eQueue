import { describe, expect, it } from "vitest";
import { phase } from "./phase";

describe("phase", () => {
  it("runs from 0 to 1 between its start and its end, and holds there", () => {
    expect([0, 70, 345, 620, 700].map((ms) => phase(ms, 70, 550))).toEqual([0, 0, 0.5, 1, 1]);
  });
});
