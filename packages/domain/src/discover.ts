import { acceptsJoins, type EventLifecycleStatus } from "./event-lifecycle.js";

/**
 * Home screen suggestions ("A queue you don't want to miss"). Pure rules; the API supplies the candidates (events the
 * person neither hosts nor is already in) and, only when they tap "near me", their rounded location.
 */
export const DISCOVER_RULES = {
  /** An event with a pin this close counts as nearby. */
  nearbyKm: 10,
  /** A joinable queue this long counts as trending. */
  trendingInQueue: 10,
  /** A saved event whose queue opens (or that starts) within this many hours counts as opening soon. */
  soonHours: 48,
  /** How many suggestions at most. */
  limit: 12,
} as const;

export type DiscoverRuleReason = "nearby" | "trending" | "soon";

export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371;
const toRad = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance in km (haversine). Good enough for "within 10 km"; no road distance. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type DiscoverCandidate = {
  status: EventLifecycleStatus;
  inQueue: number;
  startsAtMs: number;
  /** Saved events: when the host plans to open the queue. */
  queueOpensAtMs: number | null;
  /** From the visitor's location to the event's pin; null without either. */
  distanceKm: number | null;
};

/**
 * Why to suggest this event, or null to leave it out. Only events you could join now or soon: joinable (open, live,
 * paused) or saved (scheduled). Nearby wins over trending, trending over opening soon.
 */
export function discoverReason(event: DiscoverCandidate, nowMs: number): DiscoverRuleReason | null {
  const joinable = acceptsJoins(event.status);
  if (!joinable && event.status !== "scheduled") return null;
  if (event.distanceKm !== null && event.distanceKm <= DISCOVER_RULES.nearbyKm) return "nearby";
  if (joinable && event.inQueue >= DISCOVER_RULES.trendingInQueue) return "trending";
  if (event.status === "scheduled") {
    const opensMs = event.queueOpensAtMs ?? event.startsAtMs;
    if (opensMs - nowMs <= DISCOVER_RULES.soonHours * 60 * 60 * 1000) return "soon";
  }
  return null;
}

const REASON_ORDER: Record<DiscoverRuleReason, number> = { nearby: 0, trending: 1, soon: 2 };

/**
 * Keeps the events with a reason, best first: nearby closest first, trending longest queue first, opening soon
 * soonest first. At most `DISCOVER_RULES.limit`.
 */
export function rankDiscover<T extends DiscoverCandidate>(events: readonly T[], nowMs: number): (T & { reason: DiscoverRuleReason })[] {
  const opens = (event: T) => event.queueOpensAtMs ?? event.startsAtMs;
  return events
    .flatMap((event) => {
      const reason = discoverReason(event, nowMs);
      return reason ? [{ ...event, reason }] : [];
    })
    .sort(
      (a, b) =>
        REASON_ORDER[a.reason] - REASON_ORDER[b.reason] ||
        (a.reason === "nearby" ? (a.distanceKm ?? 0) - (b.distanceKm ?? 0) : 0) ||
        (a.reason === "trending" ? b.inQueue - a.inQueue : 0) ||
        opens(a) - opens(b),
    )
    .slice(0, DISCOVER_RULES.limit);
}
