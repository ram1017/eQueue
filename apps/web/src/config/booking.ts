import type { BookingStatus } from "@equeue/contracts";
import type { Tone } from "@/types";

/** How a finished booking reads on the Past tab. Typed as a full Record so a new status cannot be forgotten. */
export const BOOKING_OUTCOME: Record<BookingStatus, { figure: string; caption: string; label: string; tone: Tone }> = {
  served: { figure: "✓", caption: "served", label: "Served", tone: "ok" },
  no_show: { figure: "–", caption: "no-show", label: "No-show", tone: "alert" },
  left: { figure: "–", caption: "left", label: "Left", tone: "neutral" },
  waiting: { figure: "…", caption: "waiting", label: "Waiting", tone: "neutral" },
  called: { figure: "!", caption: "called", label: "Called", tone: "lime" },
};
