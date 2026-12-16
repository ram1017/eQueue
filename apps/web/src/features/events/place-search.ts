import { EVENT_LIMITS } from "@equeue/contracts";

/** A search hit the host can pick: the label goes into "Place", the point onto the map. */
export type PlaceSuggestion = { id: string; label: string; detail: string; lat: number; lng: number };

/** Ask for suggestions only once this much is typed, and wait this long after the last key. */
export const PLACE_SEARCH = { minChars: 3, debounceMs: 500, limit: 5 } as const;

/**
 * OpenStreetMap's Nominatim search, limited to India like the app's time zone.
 * Free, keyless, max 1 request a second: fine for hosts typing in a form, not for bulk use.
 * TODO: move behind our API (or a paid provider) before real traffic.
 */
export function placeSearchUrl(query: string): string {
  const params = new URLSearchParams({
    q: query.trim(),
    format: "jsonv2",
    countrycodes: "in",
    limit: String(PLACE_SEARCH.limit),
    addressdetails: "0",
  });
  return `https://nominatim.openstreetmap.org/search?${params}`;
}

/**
 * Nominatim's answer -> suggestions. Anything malformed is dropped, never trusted.
 * "Main Hall, Temple Road, Bengaluru, Karnataka, 560001, India" -> label "Main Hall, Temple Road", detail "Bengaluru, Karnataka".
 */
export function toPlaceSuggestions(body: unknown): PlaceSuggestion[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((row): PlaceSuggestion[] => {
    if (typeof row !== "object" || row === null) return [];
    const { place_id, display_name, lat, lon } = row as Record<string, unknown>;
    const latN = Number(lat);
    const lngN = Number(lon);
    if (typeof display_name !== "string" || !Number.isFinite(latN) || !Number.isFinite(lngN)) return [];
    const parts = display_name.split(",").map((part) => part.trim()).filter(Boolean);
    const named = parts.filter((part) => !/^\d+$/.test(part) && part !== "India");
    return [
      {
        id: String(place_id ?? display_name),
        label: named.slice(0, 2).join(", ").slice(0, EVENT_LIMITS.placeMax),
        detail: named.slice(2, 4).join(", "),
        lat: latN,
        lng: lngN,
      },
    ];
  });
}
