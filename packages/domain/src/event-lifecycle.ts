/**
 * An event's life, as the host moves it along:
 * draft (unfinished) -> scheduled ("Saved": ready, queue not open yet) -> open ("Queued": people can join)
 * -> live (serving one by one) -> closed. `paused` is a live event on hold.
 * Nothing moves on its own: a planned queue-opening time is shown, the host still presses "Open queue".
 */
export const EVENT_STATUSES = ["draft", "scheduled", "open", "live", "paused", "closed"] as const;
export type EventLifecycleStatus = (typeof EVENT_STATUSES)[number];

/**
 * What the host presses: "Open queue" on a saved event, "Start event" on a queued one, "Pause" and "Resume" while
 * serving, "Close" to end it. Serving people one by one ("Next", "No-show") changes bookings, not the event: see
 * `booking-lifecycle.ts`.
 */
export type EventHostAction = "openQueue" | "start" | "pause" | "resume" | "close";

const STEPS: Record<EventHostAction, { from: readonly EventLifecycleStatus[]; to: EventLifecycleStatus }> = {
  openQueue: { from: ["scheduled"], to: "open" },
  start: { from: ["open"], to: "live" },
  pause: { from: ["live"], to: "paused" },
  resume: { from: ["paused"], to: "live" },
  // A saved event can be closed too (the host cancels it). Drafts are never public, so they are not closed.
  close: { from: ["scheduled", "open", "live", "paused"], to: "closed" },
};

/** The status after `action`, or `null` when the action does not apply to `status`. */
export function nextEventStatus(status: EventLifecycleStatus, action: EventHostAction): EventLifecycleStatus | null {
  const step = STEPS[action];
  return step.from.includes(status) ? step.to : null;
}

/** Status of a new event: drafts stay drafts; published events open now or wait for the host. */
export function initialEventStatus(choice: {
  intent: "publish" | "draft";
  queueOpens: "now" | "scheduled";
}): EventLifecycleStatus {
  if (choice.intent === "draft") return "draft";
  return choice.queueOpens === "now" ? "open" : "scheduled";
}

/** People can join while the queue is open, while the event is live, and while it is paused (the line keeps growing). */
export function acceptsJoins(status: EventLifecycleStatus): boolean {
  return status === "open" || status === "live" || status === "paused";
}

/** The host can serve ("Next", "No-show") only while live: not before the start, not while paused. */
export function acceptsServing(status: EventLifecycleStatus): boolean {
  return status === "live";
}

/** Before the queue opens, visitors cannot join, but can ask to be told when it does. */
export function acceptsNotify(status: EventLifecycleStatus): boolean {
  return status === "scheduled";
}
