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
    expect(getActiveHomeTab("/activity/")).toBe("activity");
  });

  it("falls back to upcoming for other paths", () => {
    expect(getActiveHomeTab("/somewhere-else")).toBe("upcoming");
  });
});

describe("isNavItemActive", () => {
  const byId = (id: string) => BOTTOM_NAV.find((item) => item.id === id)!;

  it("keeps Home active only on Upcoming", () => {
    expect(isNavItemActive(byId("home"), "/")).toBe(true);
    expect(isNavItemActive(byId("home"), "/search")).toBe(false);
    expect(isNavItemActive(byId("home"), "/activity")).toBe(false);
  });

  it("marks Search and Activity on their own routes", () => {
    expect(isNavItemActive(byId("search"), "/search")).toBe(true);
    expect(isNavItemActive(byId("activity"), "/activity")).toBe(true);
  });

  it("has no Scheduled item any more", () => {
    expect(BOTTOM_NAV.map((item) => item.id)).toEqual(["home", "search", "scan", "activity", "me"]);
  });

  it("never marks the Scan button as a page", () => {
    expect(isNavItemActive(byId("scan"), "/")).toBe(false);
  });
});
