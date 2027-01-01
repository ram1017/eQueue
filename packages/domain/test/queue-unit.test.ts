import { describe, expect, it } from "vitest";
import { queueUnit } from "../src/queue-unit.ts";

describe("queueUnit", () => {
  it("counts people when every booking is one person", () => {
    expect([0, 1, 2, 12].map((count) => queueUnit(1, count))).toEqual(["people", "person", "people", "people"]);
  });

  it("counts groups as soon as a booking may be more than one person", () => {
    expect([0, 1, 2, 20].map((count) => queueUnit(2, count))).toEqual(["groups", "group", "groups", "groups"]);
    expect(queueUnit(10, 3)).toBe("groups");
  });
});
