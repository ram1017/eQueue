import { describe, expect, it } from "vitest";
import { apiBaseUrl } from "./base-url";

describe("apiBaseUrl", () => {
  it("in development, is the web app on the computer that serves the app", () => {
    expect(apiBaseUrl({ devHost: "192.168.1.12:8081" })).toBe("http://192.168.1.12:3000/api");
  });

  it("uses the configured address when there is one, without a trailing slash", () => {
    expect(apiBaseUrl({ configured: "https://example.com/api/", devHost: "192.168.1.12:8081" })).toBe("https://example.com/api");
  });

  it("says what is missing in a build that has neither", () => {
    expect(() => apiBaseUrl({})).toThrow("EXPO_PUBLIC_API_URL");
  });
});
