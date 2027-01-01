import type { Tone } from "./common";

/**
 * What the queue tracker shows, by phase. Built from a booking by `bookingToTracker`;
 * the hero card and the page header read it without knowing any booking rules.
 * A booking exists only once the host opened the queue, so there is always a place in line.
 */
export type TrackerState =
  | {
      /** The host started the event: the line moves. */
      phase: "live";
      ahead: number;
      /** What `ahead` counts: "people", or "groups" when a booking can be more than one person. */
      unit: string;
      etaMinutes: number | null;
      /** 0-100, how far the line has moved since joining. */
      progress: number;
      arriveBy: string | null;
    }
  | {
      /** Joined, but the host has not started the event: a place, no countdown. */
      phase: "queued";
      /** 1 = first in line. */
      position: number;
      /** "Today", "Tomorrow" or "Sat 14 Dec". */
      startsOn: string;
      /** "6:30 am" */
      startClock: string;
      /** "in 15h 20m" */
      startsIn: string;
    }
  | {
      /** The host paused serving: the place is kept, no wait is shown. */
      phase: "paused";
      position: number;
    }
  | { phase: "called" }
  | { phase: "finished"; label: string; tone: Tone };
