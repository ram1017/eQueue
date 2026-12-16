/**
 * An event's life, as the host moves it along:
 * draft (unfinished) -> scheduled ("Saved": ready, queue not open yet) -> open ("Queued": people can join)
 * -> live (serving one by one) -> closed. `paused` is a live event on hold.
 * Nothing moves on its own: a planned queue-opening time is shown, the host still presses "Open queue".
 */
export const EVENT_STATUSES = ["draft", "scheduled", "open", "live", "paused", "closed"] as const;
export type EventLifecycleStatus = (typeof EVENT_STATUSES)[number];

/** What the host presses: "Open queue" on a saved event, "Start event" on a queued one. */
export type EventHostAction = "openQueue" | "start";

const STEPS: Record<EventHostAction, { from: EventLifecycleStatus; to: EventLifecycleStatus }> = {
  openQueue: { from: "scheduled", to: "open" },
  start: { from: "open", to: "live" },
};

/** The status after `action`, or `null` when the action does not apply to `status`. */
export function nextEventStatus(status: EventLifecycleStatus, action: EventHostAction): EventLifecycleStatus | null {
  const step = STEPS[action];
  return status === step.from ? step.to : null;
}

/** Status of a new event: drafts stay drafts; published events open now or wait for the host. */
export function initialEventStatus(choice: {
  intent: "publish" | "draft";
  queueOpens: "now" | "scheduled";
}): EventLifecycleStatus {
  if (choice.intent === "draft") return "draft";
  return choice.queueOpens === "now" ? "open" : "scheduled";
}

/** People can join while the queue is open and while the event is live. */
export function acceptsJoins(status: EventLifecycleStatus): boolean {
  return status === "open" || status === "live";
}

/** Before the queue opens, visitors cannot join, but can ask to be told when it does. */
export function acceptsNotify(status: EventLifecycleStatus): boolean {
  return status === "scheduled";
}
