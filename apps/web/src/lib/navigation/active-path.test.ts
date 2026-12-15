import { describe, expect, it } from "vitest";
import { BOTTOM_NAV } from "@/config/navigation";
import { getActiveHomeTab, isNavItemActive, normalizePath } from "./active-path";

describe("normalizePath", () => {
  it("drops trailing slashes but keeps the root", () => {
    expect(normalizePath("/search/")).toBe("/search");
    expect(normalizePath("/")).toBe("/");
  });
});

describe("getActiveHomeTab", () => {
  it("maps each tab route to its tab", () => {
    expect(getActiveHomeTab("/")).toBe("upcoming");
    expect(getActiveHomeTab("/search")).toBe("search");
    expect(getActiveHomeTab("/scheduled")).toBe("scheduled");
    expect(getActiveHomeTab("/past")).toBe("past");
    expect(getActiveHomeTab("/create/")).toBe("create");
  });

  it("falls back to upcoming for other paths", () => {
    expect(getActiveHomeTab("/somewhere-else")).toBe("upcoming");
  });
});

describe("isNavItemActive", () => {
  const byId = (id: string) => BOTTOM_NAV.find((item) => item.id === id)!;

  it("keeps Home active on every home tab that is not Search or Scheduled", () => {
    expect(isNavItemActive(byId("home"), "/")).toBe(true);
    expect(isNavItemActive(byId("home"), "/past")).toBe(true);
    expect(isNavItemActive(byId("home"), "/create")).toBe(true);
    expect(isNavItemActive(byId("home"), "/search")).toBe(false);
  });

  it("marks Search and Scheduled on their own routes", () => {
    expect(isNavItemActive(byId("search"), "/search")).toBe(true);
    expect(isNavItemActive(byId("scheduled"), "/scheduled")).toBe(true);
  });

  it("never marks the Scan button as a page", () => {
    expect(isNavItemActive(byId("scan"), "/")).toBe(false);
  });
});
