"use client";

import "leaflet/dist/leaflet.css";
import { divIcon, type LatLngTuple } from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

export type LocationMapProps = {
  /** The pin, or `null` before one is dropped. */
  position: LatLngTuple | null;
  onPick: (position: LatLngTuple) => void;
};

/** Whole of India until a pin exists. */
const INDIA: LatLngTuple = [22.5, 79];
const PIN_ZOOM = 16;

/** A lime dot instead of Leaflet's image marker (whose PNGs bundlers lose). Classes are Tailwind, scanned from here. */
const pin = divIcon({
  className: "",
  html: '<span class="block size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-lime shadow-[0_0_0_6px] shadow-lime/25"></span>',
  iconSize: [0, 0],
});

/** Tap or click anywhere to move the pin. */
function PickOnClick({ onPick }: Pick<LocationMapProps, "onPick">) {
  useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
  return null;
}

/** Glide to the pin when it moves from outside the map (a search pick, "use my location"). */
function FollowPin({ position }: Pick<LocationMapProps, "position">) {
  const map = useMap();
  useEffect(() => {
    if (!position) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyTo(position, Math.max(map.getZoom(), PIN_ZOOM), { animate: !reduce, duration: 0.8 });
  }, [map, position]);
  return null;
}

/**
 * OpenStreetMap's own tiles: free and keyless (fair use; heavy traffic needs a tile provider later).
 * They are light, so the tile layer is darkened with a CSS filter where the map is placed.
 * Browser only (Leaflet needs `window`): load it with `next/dynamic` and `ssr: false`.
 */
export default function LocationMap({ position, onPick }: LocationMapProps) {
  // Next keeps a page you leave alive but hidden (React <Activity>): its effects are cleaned up, so react-leaflet
  // destroys the Leaflet map, yet the component keeps its state and would reuse that dead map when you come back
  // ("reading 'appendChild'"). A new key on every reveal gives MapContainer a fresh map each time.
  const [instance, setInstance] = useState<number | null>(null);
  useEffect(() => {
    // Deliberate: the effect running *is* the "shown again" signal; there is no render-time way to know it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInstance((previous) => (previous ?? 0) + 1);
    return () => setInstance(null);
  }, []);
  if (instance === null) return null;

  return (
    <MapContainer
      key={instance}
      center={position ?? INDIA}
      zoom={position ? PIN_ZOOM : 4}
      scrollWheelZoom={false}
      className="size-full bg-panel"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      <PickOnClick onPick={onPick} />
      <FollowPin position={position} />
      {position && <Marker position={position} icon={pin} />}
    </MapContainer>
  );
}
