"use client";

import type { LatLngTuple } from "leaflet";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { EVENT_LIMITS } from "@equeue/contracts";
import { usePlaceSearch } from "./use-place-search";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

export type PlacePickerProps = {
  defaultPlace: string;
  defaultPosition: LatLngTuple | null;
  placeError?: string;
  locationError?: string;
};

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/**
 * "Place": whatever the host types is the place. The map only helps: suggestions while typing
 * (OpenStreetMap), and an optional pin from a suggestion, a tap or "use my location".
 * Sends `place`, and `lat`/`lng` (empty when there is no pin).
 */
export function PlacePicker({ defaultPlace, defaultPosition, placeError, locationError }: PlacePickerProps) {
  const listId = useId();
  const [place, setPlace] = useState(defaultPlace);
  const [position, setPosition] = useState<LatLngTuple | null>(defaultPosition);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const search = usePlaceSearch(searching ? place : null);
  const open = searching && (search.suggestions.length > 0 || search.loading || search.failed);

  function useMyLocation() {
    if (!("geolocation" in navigator)) return setLocateFailed(true);
    setLocating(true);
    setLocateFailed(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition([coords.latitude, coords.longitude]);
        setLocating(false);
      },
      () => {
        setLocateFailed(true);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div>
      <label htmlFor="place" className="mb-2 block text-sm font-medium text-muted">
        Place <span className="text-muted/60">(pin on the map optional)</span>
      </label>
      <div className="relative">
        <div
          className={`flex min-h-14 items-center gap-3 rounded-2xl border bg-black/40 px-4 transition
            focus-within:border-lime focus-within:ring-4 focus-within:ring-lime/15 motion-reduce:transition-none
            ${placeError ? "border-alert/70" : "border-line"}`}
        >
          <Icon name="search" className="size-5 shrink-0 text-muted" />
          <input
            id="place"
            name="place"
            value={place}
            maxLength={EVENT_LIMITS.placeMax}
            onChange={(e) => {
              setPlace(e.target.value);
              setSearching(true);
            }}
            onBlur={() => setTimeout(() => setSearching(false), 150)}
            onKeyDown={(e) => e.key === "Escape" && setSearching(false)}
            placeholder="Type the place, e.g. Main Hall, Temple Road"
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={placeError ? true : undefined}
            aria-describedby={placeError ? "place-error" : undefined}
            className="w-full bg-transparent outline-none placeholder:text-muted/50"
          />
        </div>

        {open && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl shadow-black/60"
          >
            {search.loading && <li className="px-4 py-3 text-sm text-muted">Searching…</li>}
            {search.failed && <li className="px-4 py-3 text-sm text-muted">Search is unavailable. Tap the map instead.</li>}
            {search.suggestions.map((suggestion) => (
              <li key={suggestion.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  // mousedown, so the pick lands before the input's blur closes the list
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setPlace(suggestion.label);
                    setPosition([suggestion.lat, suggestion.lng]);
                    setSearching(false);
                  }}
                  className="flex min-h-12 w-full flex-col justify-center px-4 py-2 text-left transition hover:bg-white/[0.05] focus-visible:bg-white/[0.05] focus-visible:outline-none motion-reduce:transition-none"
                >
                  <span className="text-sm font-semibold">{suggestion.label}</span>
                  {suggestion.detail && <span className="text-xs text-muted">{suggestion.detail}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {placeError && (
        <p id="place-error" role="alert" className="mt-2 text-sm text-alert">
          {placeError}
        </p>
      )}

      {/* isolate: Leaflet's own z-indexes must stay under the sticky top bar */}
      <div
        className={`relative isolate mt-3 h-56 overflow-hidden rounded-2xl border sm:h-72
          [&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.95)_contrast(0.9)_saturate(0.6)]
          [&_.leaflet-bar]:!border-line [&_.leaflet-bar_a]:!border-line [&_.leaflet-bar_a]:!bg-panel [&_.leaflet-bar_a]:!text-text
          [&_.leaflet-control-attribution]:!bg-black/60 [&_.leaflet-control-attribution]:!text-muted [&_.leaflet-control-attribution_a]:!text-text
          ${locationError ? "border-alert/70" : "border-line"}`}
      >
        <LocationMap position={position} onPick={(next) => setPosition(next)} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span aria-live="polite">
          {position ? `Pin at ${round(position[0])}, ${round(position[1])}` : "Pin is optional: it helps visitors find you."}
        </span>
        <span className="flex gap-2">
          {position && (
            <button
              type="button"
              onClick={() => setPosition(null)}
              className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-muted ring-1 ring-line transition hover:text-text motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime"
            >
              Remove pin
            </button>
          )}
          <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-text ring-1 ring-line transition hover:ring-lime/40 disabled:opacity-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-lime" />
          {locating ? "Locating…" : "Use my location"}
          </button>
        </span>
      </div>
      {locateFailed && <p className="mt-1 text-xs text-muted">Could not get your location. Tap the map instead.</p>}
      {locationError && (
        <p role="alert" className="mt-1 text-sm text-alert">
          {locationError}
        </p>
      )}

      <input type="hidden" name="lat" value={position ? String(round(position[0])) : ""} />
      <input type="hidden" name="lng" value={position ? String(round(position[1])) : ""} />
    </div>
  );
}
