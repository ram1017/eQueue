import type { DiscoverEvent } from "@equeue/contracts";
import { createLoader } from "@/lib/data/loader";

export type Place = { lat: number; lng: number };
export type NearState = "idle" | "locating" | "on" | "denied" | "failed";
export type Discover = ReturnType<typeof createDiscover>;

type DiscoverOptions = {
  load: (near?: Place) => Promise<DiscoverEvent[]>;
  /** Where the phone is, asking the person first; `null` when they say no. */
  locate: () => Promise<Place | null>;
};

/**
 * The suggestions, and "Show events near me". The location is asked for only on that tap (or when a nearby list is
 * pulled down), sent once and never kept.
 */
export function createDiscover({ load, locate }: DiscoverOptions) {
  const list = createLoader(() => load());
  let near: NearState = "idle";
  const listeners = new Set<() => void>();

  function setNear(next: NearState) {
    near = next;
    listeners.forEach((listener) => listener());
  }

  async function loadNear(): Promise<NearState> {
    try {
      const place = await locate();
      if (!place) return "denied";
      list.put(await load(place));
      return "on";
    } catch {
      return "failed";
    }
  }

  return {
    list,
    getNear: () => near,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async showNear(): Promise<void> {
      if (near === "locating") return;
      setNear("locating");
      setNear(await loadNear());
    },
    /** On every visit. A nearby list stays as it is: loading it again would need the location again. */
    async reload(): Promise<void> {
      if (near !== "on") await list.reload();
    },
    /** When pulled down. If a nearby list cannot be renewed, the old one stays. */
    async refresh(): Promise<void> {
      if (near === "on") await loadNear();
      else await list.reload();
    },
  };
}
