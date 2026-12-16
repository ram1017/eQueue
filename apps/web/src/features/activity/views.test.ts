import { describe, expect, it } from "vitest";
import { joinedSections, parseActivityView } from "./views";

describe("parseActivityView", () => {
  it("opens Hosted only for view=hosted, Joined otherwise", () => {
    expect(parseActivityView("hosted")).toBe("hosted");
    expect(parseActivityView(undefined)).toBe("joined");
    expect(parseActivityView("other")).toBe("joined");
    expect(parseActivityView(["hosted", "x"])).toBe("joined");
  });
});

describe("joinedSections", () => {
  it("lists queues still to come before finished ones", () => {
    expect(joinedSections(["a"], ["b", "c"]).map((s) => [s.label, s.items])).toEqual([
      ["Coming up", ["a"]],
      ["Served & past", ["b", "c"]],
    ]);
  });

  it("drops an empty section", () => {
    expect(joinedSections([], ["b"]).map((s) => s.key)).toEqual(["history"]);
    expect(joinedSections([], [])).toEqual([]);
  });
});
