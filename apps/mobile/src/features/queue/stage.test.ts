import { describe, expect, it } from "vitest";
import { calledSize, laneAfter, laneSlots, limeLevel, numeralSize, numeralTracking, startLane } from "./stage";

describe("limeLevel", () => {
  const sizes = { stage: 600, top: 100, screen: 870 };

  it("rises from the bottom of the stage to just under the event's name as the line moves", () => {
    expect([0, 25, 100].map((progress) => limeLevel({ phase: "live", progress }, sizes))).toEqual([600, 475, 100]);
  });

  it("stays low until the host starts, so a first place in a queue that is not moving never looks like your turn", () => {
    expect(limeLevel({ phase: "queued", progress: 100 }, sizes)).toBe(600);
  });

  it("covers the whole screen on your turn, edge included, and drains when it is over", () => {
    expect(limeLevel({ phase: "called" }, sizes)).toBe(-40);
    expect(limeLevel({ phase: "finished" }, sizes)).toBe(910);
  });
});

describe("numeralSize", () => {
  it("is as large as the design when there is room", () => {
    expect(numeralSize("12", 412, 330)).toBe(230);
  });

  it("shrinks for more digits, a narrow phone or a short one", () => {
    expect(numeralSize("120", 412, 330)).toBeLessThan(230);
    expect(numeralSize("120", 360, 330)).toBeLessThan(numeralSize("120", 412, 330));
    expect(numeralSize("4", 412, 120)).toBe(150);
  });

  it("leaves room at the sides for the widest numbers", () => {
    for (const text of ["8", "88", "#88", "888", "#888", "8888"]) expect(numeralSize(text, 360, 400) * text.length * (0.65 + numeralTracking(text))).toBeLessThanOrEqual(360 - 48);
  });

  it("sets digits tight, but keeps them off the #", () => {
    expect(numeralTracking("12")).toBe(-0.07);
    expect(numeralTracking("#1")).toBe(-0.02);
  });
});

describe("calledSize", () => {
  it("is large when there is room, and shrinks to leave the pass clear", () => {
    expect(calledSize(390, 400)).toBe(116);
    expect(calledSize(800, 900)).toBe(130);
    expect(calledSize(390, 150)).toBe(79);
    expect(calledSize(320, 20)).toBe(40);
  });
});

describe("the lane", () => {
  it("fits as many people as the phone is wide, seven at most", () => {
    expect([320, 360, 412, 800].map(laneSlots)).toEqual([4, 5, 7, 7]);
  });

  it("keeps each person's own dot as they move up, and lets the front one go", () => {
    const start = startLane(5);
    expect(start).toEqual({ ahead: 5, front: 0, leaving: 0 });
    expect(laneAfter(start, 4)).toEqual({ ahead: 4, front: 1, leaving: 1 });
    // Two at once: someone left the line while another was called.
    expect(laneAfter(laneAfter(start, 4), 2)).toEqual({ ahead: 2, front: 3, leaving: 2 });
  });

  it("does not move when nothing changed or the line grew", () => {
    const start = startLane(5);
    expect(laneAfter(start, 5)).toBe(start);
    expect(laneAfter(start, 6)).toEqual({ ahead: 6, front: 0, leaving: 0 });
  });
});
