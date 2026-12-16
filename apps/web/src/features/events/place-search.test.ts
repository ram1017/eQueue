import { describe, expect, it } from "vitest";
import { placeSearchUrl, toPlaceSuggestions } from "./place-search";

describe("placeSearchUrl", () => {
  it("searches India only, a few results, trimmed", () => {
    const url = new URL(placeSearchUrl("  temple road "));
    expect(url.host).toBe("nominatim.openstreetmap.org");
    expect(url.searchParams.get("q")).toBe("temple road");
    expect(url.searchParams.get("countrycodes")).toBe("in");
    expect(url.searchParams.get("limit")).toBe("5");
  });
});

describe("toPlaceSuggestions", () => {
  it("turns hits into a short label, a detail line and a point, skipping postcodes and the country", () => {
    const [hit] = toPlaceSuggestions([
      { place_id: 7, display_name: "Main Hall, Temple Road, Bengaluru, Karnataka, 560001, India", lat: "12.97", lon: "77.59" },
    ]);
    expect(hit).toEqual({ id: "7", label: "Main Hall, Temple Road", detail: "Bengaluru, Karnataka", lat: 12.97, lng: 77.59 });
  });

  it("drops anything malformed", () => {
    expect(toPlaceSuggestions(null)).toEqual([]);
    expect(toPlaceSuggestions([{ display_name: "X", lat: "north", lon: "1" }, "nope"])).toEqual([]);
  });
});
