import { describe, expect, it } from "vitest";
import { safeNextPath, withNext } from "./next-path";

describe("safeNextPath", () => {
  it.each([
    ["/queue/abc", "/queue/abc"],
    ["/events?q=x", "/events?q=x"],
    [null, "/"],
    ["", "/"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
  ])("%s -> %s", (value, expected) => {
    expect(safeNextPath(value)).toBe(expected);
  });
});

describe("withNext", () => {
  it("adds next to a path", () => {
    expect(withNext("/welcome", "/queue/abc")).toBe("/welcome?next=%2Fqueue%2Fabc");
  });
  it("joins an existing query", () => {
    expect(withNext("/verify?email=asha%40example.com", "/e/ABC123")).toBe("/verify?email=asha%40example.com&next=%2Fe%2FABC123");
  });
  it("leaves the path alone when next is home", () => {
    expect(withNext("/verify?email=asha%40example.com", "/")).toBe("/verify?email=asha%40example.com");
  });
});
