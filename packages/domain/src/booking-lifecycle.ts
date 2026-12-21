/**
 * A booking's life, inside one event:
 * waiting (in line) -> called ("your turn, come now") -> served.
 * The host's one "Next" button serves the person currently called (if any) and calls the head of the line, so the host
 * taps once per person and every visitor gets a "your turn" moment. "No-show" ends the called person (or, as "Remove",
 * someone still waiting). The visitor can leave at any time. Closing the event ends everyone still in line as `left`.
 * Skipping someone is not a separate step: it is a no-show.
 */
export const BOOKING_STATUSES = ["waiting", "called", "served", "no_show", "left"] as const;
export type BookingLifecycleStatus = (typeof BOOKING_STATUSES)[number];

export type BookingAction = "call" | "serve" | "noShow" | "leave" | "eventClosed";

const ACTIVE = ["waiting", "called"] as const satisfies readonly BookingLifecycleStatus[];

const STEPS: Record<BookingAction, { from: readonly BookingLifecycleStatus[]; to: BookingLifecycleStatus }> = {
  call: { from: ["waiting"], to: "called" },
  serve: { from: ["called"], to: "served" },
  noShow: { from: ACTIVE, to: "no_show" },
  leave: { from: ACTIVE, to: "left" },
  eventClosed: { from: ACTIVE, to: "left" },
};

/** The status after `action`, or `null` when the action does not apply to `status` (e.g. a finished booking). */
export function nextBookingStatus(status: BookingLifecycleStatus, action: BookingAction): BookingLifecycleStatus | null {
  const step = STEPS[action];
  return step.from.includes(status) ? step.to : null;
}

/** Whether some action moves a booking from `from` to `to` (e.g. waiting → called, called → served). */
export function canBecome(from: BookingLifecycleStatus, to: BookingLifecycleStatus): boolean {
  return Object.values(STEPS).some((step) => step.to === to && step.from.includes(from));
}

/** Still in the line (waiting or called): it has a Redis rank and shows under Upcoming. */
export function isActiveBooking(status: BookingLifecycleStatus): boolean {
  return (ACTIVE as readonly BookingLifecycleStatus[]).includes(status);
}
