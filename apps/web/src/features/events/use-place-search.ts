"use client";

import { useEffect, useState } from "react";
import { PLACE_SEARCH, placeSearchUrl, toPlaceSuggestions, type PlaceSuggestion } from "./place-search";

export type PlaceSearch = { suggestions: PlaceSuggestion[]; loading: boolean; failed: boolean };

/**
 * Suggestions for what the host typed: waits for a pause in typing, cancels stale requests.
 * Pass `null` to stop searching (e.g. right after a suggestion was picked).
 */
export function usePlaceSearch(query: string | null): PlaceSearch {
  const [state, setState] = useState<PlaceSearch & { for: string }>({ for: "", suggestions: [], loading: false, failed: false });
  const term = query?.trim() ?? "";
  const active = term.length >= PLACE_SEARCH.minChars;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState({ for: term, suggestions: [], loading: true, failed: false });
      try {
        const response = await fetch(placeSearchUrl(term), {
          signal: controller.signal,
          headers: { "Accept-Language": "en" },
        });
        if (!response.ok) throw new Error(String(response.status));
        setState({ for: term, suggestions: toPlaceSuggestions(await response.json()), loading: false, failed: false });
      } catch {
        if (!controller.signal.aborted) setState({ for: term, suggestions: [], loading: false, failed: true });
      }
    }, PLACE_SEARCH.debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, active]);

  // Results for an older query, or for a query too short to search, are never shown.
  if (!active || state.for !== term) return { suggestions: [], loading: false, failed: false };
  return state;
}
