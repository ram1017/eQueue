import { describe, expect, it } from "vitest";
import { BOTTOM_NAV } from "@/config/navigation";
import { highlightBox, isAtEdge, navIndex } from "./nav-highlight";

describe("navIndex", () => {
  it("finds each tab in the order it is drawn", () => {
    expect(BOTTOM_NAV.map((item) => navIndex(item.route))).toEqual([0, 1, 2, 3, 4]);
  });

  it("answers -1 for a screen that is not in the bar", () => {
    expect(navIndex("event")).toBe(-1);
    expect(navIndex(undefined)).toBe(-1);
  });
});

describe("highlightBox", () => {
  it("sits on the active item, one slot wide", () => {
    expect(highlightBox(0, 350)).toEqual({ width: 70, x: 0 });
    expect(highlightBox(1, 350)).toEqual({ width: 70, x: 70 });
    expect(highlightBox(3, 350)).toEqual({ width: 70, x: 210 });
  });

  it("never passes the right end of the row", () => {
    const { width, x } = highlightBox(BOTTOM_NAV.length - 1, 361);
    expect(x + width).toBeCloseTo(361);
  });

  it("stays at the start for a screen outside the bar", () => {
    expect(highlightBox(-1, 350).x).toBe(0);
  });
});

describe("isAtEdge", () => {
  it("is true only for the first and last items, where the highlight must stop at the wall", () => {
    expect(BOTTOM_NAV.map((_, index) => isAtEdge(index))).toEqual([true, false, false, false, true]);
  });
});
