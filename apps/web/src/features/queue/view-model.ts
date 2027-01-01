import type { BookingSummary } from "@equeue/contracts";
import { queueUnit } from "@equeue/domain";
import { BOOKING_OUTCOME } from "@/config/booking";
import { formatClock, formatDayLabel, formatStartsIn } from "@/lib/format/time";
import type { TicketBadge, TrackerState } from "@/types";
import { progressPercent } from "./queue-math";

const MINUTE_MS = 60_000;

/** Decides which phase of the tracker a booking is in. All wording rules for the page start here. */
export function bookingToTracker(booking: BookingSummary, nowMs: number): TrackerState {
  const { event } = booking;

  if (booking.status !== "waiting" && booking.status !== "called") {
    // Everyone in line when the host closes ends as "left": say what happened.
    if (booking.status === "left" && event.status === "closed") return { phase: "finished", label: "Event closed", tone: "neutral" };
    const { label, tone } = BOOKING_OUTCOME[booking.status];
    return { phase: "finished", label, tone };
  }

  if (booking.status === "called") return { phase: "called" };

  const ahead = booking.ahead ?? 0;

  if (event.status === "paused") return { phase: "paused", position: ahead + 1 };

  // In the queue, but the host has not started the event: a place, and when it starts. No countdown yet.
  if (event.status !== "live") {
    const minutes = Math.ceil((Date.parse(event.startsAt) - nowMs) / MINUTE_MS);
    return {
      phase: "queued",
      position: ahead + 1,
      startsOn: formatDayLabel(event.startsAt, nowMs),
      startClock: formatClock(event.startsAt),
      startsIn: formatStartsIn(minutes),
    };
  }

  return {
    phase: "live",
    ahead,
    unit: queueUnit(event.maxGroupSize, ahead),
    etaMinutes: booking.etaMinutes,
    progress: progressPercent(ahead, booking.aheadAtJoin),
    arriveBy: booking.arriveBy ? formatClock(booking.arriveBy) : null,
  };
}

/** Leaving only makes sense while there is a place to give up. */
export function canLeaveQueue(state: TrackerState): boolean {
  return state.phase === "live" || state.phase === "queued" || state.phase === "paused";
}

export type LeaveCopy = { title: string; body: string; confirm: string };

/** Wording of the "Leave queue?" confirmation. Says what is lost, and what the person can do next. */
export function leaveCopy(state: TrackerState): LeaveCopy {
  if (state.phase === "queued" || state.phase === "paused") {
    return {
      title: "Leave the queue?",
      body: `You will lose your place (#${state.position} in line). You can rejoin while the queue is open, but at the back.`,
      confirm: "Leave queue",
    };
  }
  return {
    title: "Leave the queue?",
    body: `You will lose ${state.phase === "live" ? `your place (${state.ahead} ${state.unit} ahead)` : "your place"}. You can rejoin, but at the back.`,
    confirm: "Leave queue",
  };
}

/** The status chip above the title: "Live" once the host started the event, "Queued" before. */
export function trackerBadge(state: TrackerState): TicketBadge {
  switch (state.phase) {
    case "live":
      return { label: "Live", tone: "lime", pulse: true };
    case "called":
      return { label: "Your turn", tone: "lime", pulse: true };
    case "queued":
      return { label: "Queued", tone: "ok" };
    case "paused":
      return { label: "Paused", tone: "neutral" };
    case "finished":
      return { label: state.label, tone: state.tone };
  }
}
