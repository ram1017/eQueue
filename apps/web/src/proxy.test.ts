import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { lastForwardedFor } from "@/lib/api/client-ip";
import { proxy } from "./proxy";

describe("lastForwardedFor", () => {
  it.each([
    ["203.0.113.9", "203.0.113.9"],
    ["203.0.113.9, 10.0.0.1", "10.0.0.1"],
    ["forged, 198.51.100.4 ", "198.51.100.4"],
    ["", null],
    [null, null],
  ])("%s -> %s", (value, expected) => {
    expect(lastForwardedFor(value)).toBe(expected);
  });
});

describe("proxy without a session", () => {
  const visit = (path: string) => proxy(new NextRequest(new URL(path, "http://localhost:3000")));

  it.each([
    "/_next/static/chunks/%5Broot-of-the-server%5D__0jjq_4dk4sste._.css",
    "/_next/static/chunks/main.js",
    "/_next/image?url=%2Fnext.svg&w=64&q=75",
    "/favicon.ico",
    "/next.svg",
  ])("lets the file %s load (no redirect to /login)", (path) => {
    expect(visit(path).headers.get("location")).toBeNull();
  });

  it("sends a page to /login, keeping where the person was going", () => {
    expect(visit("/queue/abc").headers.get("location")).toBe("http://localhost:3000/login?next=%2Fqueue%2Fabc");
  });

  it("lets the login screen through", () => {
    expect(visit("/login").headers.get("location")).toBeNull();
  });
});
