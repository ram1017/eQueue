import type { Tone } from "./common";

/**
 * What the queue tracker shows, by phase. Built from a booking by `bookingToTracker`;
 * the hero card and the page header read it without knowing any booking rules.
 */
export type TrackerState =
  | {
      phase: "live";
      ahead: number;
      etaMinutes: number | null;
      /** 0-100, how far the line has moved since booking. */
      progress: number;
      arriveBy: string | null;
    }
  | { phase: "called" }
  | {
      phase: "scheduled";
      /** "Today", "Tomorrow" or "Sat 14 Dec". */
      startsOn: string;
      /** "6:30 am" */
      startClock: string;
      /** "in 15h 20m" */
      startsIn: string;
      /** People who booked before you, when known. */
      bookedAhead: number | null;
      reminder: boolean;
    }
  | { phase: "finished"; label: string; tone: Tone };
