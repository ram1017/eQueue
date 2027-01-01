import type { BookingSummary } from "@equeue/contracts";
import { queueUnit } from "@equeue/domain";
import type { ChipTone } from "@/components/chip";
import { formatClock, formatDayLabel, formatMinutes, formatStartsIn } from "@/lib/format/time";

/** The tracker's phases and words, the same as the web's (apps/web/src/features/queue/view-model.ts). */

type Tone = ChipTone;

export type TrackerState =
  /** The host started the event: the line moves. `progress`: 0-100, how far it has moved since joining. `unit`: what `ahead` counts. */
  | { phase: "live"; ahead: number; unit: string; etaMinutes: number | null; progress: number; arriveBy: string | null }
  /** Joined, but the host has not started the event: a place, no countdown. */
  | { phase: "queued"; position: number; progress: number; startsOn: string; startClock: string; startsIn: string }
  /** The host paused serving: the place is kept, no wait is shown. */
  | { phase: "paused"; position: number; progress: number }
  | { phase: "called" }
  | { phase: "finished"; label: string; tone: Tone };

/** The phases with a place in line. */
export type WaitingState = Extract<TrackerState, { progress: number }>;

const OUTCOME: Record<Exclude<BookingSummary["status"], "waiting" | "called">, { label: string; tone: Tone }> = {
  served: { label: "Served", tone: "ok" },
  no_show: { label: "No-show", tone: "alert" },
  left: { label: "Left", tone: "neutral" },
};

/** How far the line has moved since joining. Without a usable starting size: nothing until it is your turn. */
export function progressPercent(ahead: number, aheadAtJoin: number | null): number {
  if (aheadAtJoin === null || aheadAtJoin <= 0) return ahead === 0 ? 100 : 0;
  return Math.round(Math.min(100, Math.max(0, ((aheadAtJoin - ahead) / aheadAtJoin) * 100)));
}

export function bookingToTracker(booking: BookingSummary, nowMs: number): TrackerState {
  const { event } = booking;
  if (booking.status === "called") return { phase: "called" };
  if (booking.status !== "waiting") {
    // Everyone in line when the host closes ends as "left": say what happened.
    if (booking.status === "left" && event.status === "closed") return { phase: "finished", label: "Event closed", tone: "neutral" };
    return { phase: "finished", ...OUTCOME[booking.status] };
  }

  const ahead = booking.ahead ?? 0;
  const progress = progressPercent(ahead, booking.aheadAtJoin);
  if (event.status === "paused") return { phase: "paused", position: ahead + 1, progress };
  if (event.status !== "live") {
    return {
      phase: "queued",
      position: ahead + 1,
      progress,
      startsOn: formatDayLabel(event.startsAt, nowMs),
      startClock: formatClock(event.startsAt),
      startsIn: formatStartsIn(Math.ceil((Date.parse(event.startsAt) - nowMs) / 60_000)),
    };
  }
  return { phase: "live", ahead, unit: queueUnit(event.maxGroupSize, ahead), etaMinutes: booking.etaMinutes, progress, arriveBy: booking.arriveBy ? formatClock(booking.arriveBy) : null };
}

/** "Today" and "Tomorrow" lose their capital inside a sentence; "Sun 3 Jan" keeps it. */
function midSentence(day: string): string {
  return day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day;
}

/** The big number on the stage, and the words around it. */
export function stageWords(state: WaitingState): { numeral: string; caption: string; foot: string[] } {
  if (state.phase === "live") {
    const wait = state.etaMinutes === null ? [] : [state.etaMinutes < 1 ? "Any moment now" : `About ${formatMinutes(state.etaMinutes)}`];
    return {
      numeral: String(state.ahead),
      caption: `${state.unit} ahead`,
      foot: [...wait, state.arriveBy ? `Arrive by ${state.arriveBy}` : "We will tell you when to arrive"],
    };
  }
  return {
    numeral: `#${state.position}`,
    caption: "your place in line",
    foot: state.phase === "queued" ? [`Event starts ${midSentence(state.startsOn)}, ${state.startClock}, ${state.startsIn}`] : [],
  };
}

/** Leaving only makes sense while there is a place to give up. */
export function canLeaveQueue(state: TrackerState): boolean {
  return state.phase === "live" || state.phase === "queued" || state.phase === "paused";
}

/** Wording of the "Leave queue?" confirmation. Says what is lost, and what the person can do next. */
export function leaveCopy(state: TrackerState): { title: string; body: string } {
  const title = "Leave the queue?";
  if (state.phase === "queued" || state.phase === "paused") {
    return { title, body: `You will lose your place (#${state.position} in line). You can rejoin while the queue is open, but at the back.` };
  }
  return { title, body: `You will lose ${state.phase === "live" ? `your place (${state.ahead} ${state.unit} ahead)` : "your place"}. You can rejoin, but at the back.` };
}

/** The status at the top: "Live" once the host started the event, "Queued" before. */
export function trackerBadge(state: TrackerState): { label: string; tone: Tone; pulse?: boolean } {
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
