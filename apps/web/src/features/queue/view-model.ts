import type { BookingSummary } from "@equeue/contracts";
import { BOOKING_OUTCOME } from "@/config/booking";
import { formatClock, formatDayLabel, formatStartsIn } from "@/lib/format/time";
import type { TicketBadge, TrackerState } from "@/types";
import { progressPercent } from "./queue-math";

const MINUTE_MS = 60_000;

/** Decides which phase of the tracker a booking is in. All wording rules for the page start here. */
export function bookingToTracker(booking: BookingSummary, nowMs: number): TrackerState {
  const { event } = booking;

  if (booking.status !== "waiting" && booking.status !== "called") {
    const { label, tone } = BOOKING_OUTCOME[booking.status];
    return { phase: "finished", label, tone };
  }

  // No live position yet: the queue has not started, so show when it will.
  if (booking.ahead === null) {
    const minutes = Math.ceil((Date.parse(event.startsAt) - nowMs) / MINUTE_MS);
    return {
      phase: "scheduled",
      startsOn: formatDayLabel(event.startsAt, nowMs),
      startClock: formatClock(event.startsAt),
      startsIn: formatStartsIn(minutes),
      bookedAhead: booking.bookedAhead,
      reminder: booking.reminder,
    };
  }

  if (booking.status === "called") return { phase: "called" };

  return {
    phase: "live",
    ahead: booking.ahead,
    etaMinutes: booking.etaMinutes,
    progress: progressPercent(booking.ahead, booking.aheadAtJoin),
    arriveBy: booking.arriveBy ? formatClock(booking.arriveBy) : null,
  };
}

/** Leaving only makes sense while there is a place to give up. */
export function canLeaveQueue(state: TrackerState): boolean {
  return state.phase === "live" || state.phase === "scheduled";
}

export type LeaveCopy = { title: string; body: string; confirm: string };

/** Wording of the "Leave queue?" confirmation. Says what is lost, and what the person can do next. */
export function leaveCopy(state: TrackerState): LeaveCopy {
  const place = (count: number | null) => (count === null ? "your place" : `your place (${count} ahead)`);
  if (state.phase === "scheduled") {
    return {
      title: "Leave the queue?",
      body: `Your booking will be cancelled and you will lose ${place(state.bookedAhead)}. You can book again while the event is open.`,
      confirm: "Leave queue",
    };
  }
  return {
    title: "Leave the queue?",
    body: `You will lose ${place(state.phase === "live" ? state.ahead : null)}. You can rejoin, but at the back.`,
    confirm: "Leave queue",
  };
}

/** The status chip above the title: "Live" only while the queue is running, otherwise the start time. */
export function trackerBadge(state: TrackerState): TicketBadge {
  switch (state.phase) {
    case "live":
      return { label: "Live", tone: "lime", pulse: true };
    case "called":
      return { label: "Your turn", tone: "lime", pulse: true };
    case "scheduled":
      return { label: `Starts ${state.startsOn}, ${state.startClock}`, tone: "neutral" };
    case "finished":
      return { label: state.label, tone: state.tone };
  }
}
