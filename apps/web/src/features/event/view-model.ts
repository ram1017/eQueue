import type { EventPage } from "@equeue/contracts";
import { acceptsJoins, acceptsNotify } from "@equeue/domain";
import { formatClock, formatDayLabel, formatMinutes } from "@/lib/format/time";
import type { TicketBadge } from "@/types";

/** What the visitor can do on the event page, by the event's stage. */
export type EventCta =
  | { kind: "joined"; bookingId: string }
  | { kind: "join"; maxGroupSize: number }
  | { kind: "notify"; on: boolean }
  | { kind: "closed" };

export type EventPageView = {
  badge: TicketBadge;
  /** One line under the title about the queue's stage. */
  status: string;
  stats: { label: string; value: string }[];
  details: { label: string; value: string }[];
  cta: EventCta;
};

/**
 * The public event page. Saved: visible, not joinable, "Notify me". Queued: join, the event has not started.
 * Live: join, the line is moving, with the current wait. Paused: join, no wait until the host resumes. Finished: nothing to do.
 */
export function eventPageView(event: EventPage, nowMs: number): EventPageView {
  const when = `${formatDayLabel(event.startsAt, nowMs)}, ${formatClock(event.startsAt)}`;
  const details = [
    { label: "Event starts", value: when },
    { label: "Place", value: event.venue },
    { label: "Group size", value: event.maxGroupSize === 1 ? "One person per booking" : `Up to ${event.maxGroupSize} per booking` },
    ...(event.description ? [{ label: "About", value: event.description }] : []),
  ];
  const inLine = { label: event.maxGroupSize === 1 ? "People in line" : "Groups in line", value: String(event.inQueue) };
  const cta: EventCta = event.myBookingId
    ? { kind: "joined", bookingId: event.myBookingId }
    : acceptsJoins(event.status)
      ? { kind: "join", maxGroupSize: event.maxGroupSize }
      : acceptsNotify(event.status)
        ? { kind: "notify", on: event.notify }
        : { kind: "closed" };

  switch (event.status) {
    case "live":
      return {
        badge: { label: "Live", tone: "lime", pulse: true },
        status: "The event has started and the line is moving.",
        stats: [
          inLine,
          { label: "Est. wait", value: event.estWaitMinutes > 0 ? `~${formatMinutes(event.estWaitMinutes)}` : "–" },
        ],
        details,
        cta,
      };
    case "paused":
      return {
        badge: { label: "Paused", tone: "alert" },
        status: "The host paused for a moment. You can still join and keep your place.",
        stats: [
          inLine,
          { label: "Est. wait", value: "–" },
        ],
        details,
        cta,
      };
    case "open":
      return {
        badge: { label: "Queue open", tone: "ok" },
        status: "The queue is open. The event has not started yet: join now to keep your place.",
        stats: [
          inLine,
          { label: "Starts", value: formatClock(event.startsAt) },
        ],
        details,
        cta,
      };
    case "scheduled":
      return {
        badge: { label: "Not open yet", tone: "neutral" },
        status: event.queueOpensAt
          ? `The host plans to open the queue ${formatDayLabel(event.queueOpensAt, nowMs).toLowerCase()}, ${formatClock(event.queueOpensAt)}.`
          : "The host has not opened the queue yet.",
        stats: [],
        details,
        cta,
      };
    default:
      return { badge: { label: "Finished", tone: "neutral" }, status: "This event has finished.", stats: [], details, cta };
  }
}
