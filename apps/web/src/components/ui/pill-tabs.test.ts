import { describe, expect, it } from "vitest";
import { edgeOf } from "./pill-tabs";

describe("edgeOf", () => {
  const three = [{ id: "upcoming" }, { id: "search" }, { id: "activity" }];

  it("marks the first and last items as walls, the rest as middle", () => {
    expect(edgeOf(three, "upcoming")).toBe("start");
    expect(edgeOf(three, "search")).toBeNull();
    expect(edgeOf(three, "activity")).toBe("end");
  });

  it("with two items, both are walls", () => {
    expect(edgeOf([{ id: "joined" }, { id: "hosted" }], "joined")).toBe("start");
    expect(edgeOf([{ id: "joined" }, { id: "hosted" }], "hosted")).toBe("end");
  });
});
