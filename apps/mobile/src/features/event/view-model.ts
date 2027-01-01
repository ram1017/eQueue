import type { EventPage } from "@equeue/contracts";
import { acceptsJoins, acceptsNotify } from "@equeue/domain";
import type { ChipTone } from "@/components/chip";
import { formatClock, formatDayLabel, formatMinutes, formatWhen } from "@/lib/format/time";

/** The event page's words, the same as the web's (apps/web/src/features/event/view-model.ts), plus "Paused". */

/** What the visitor can do on the event page, by the event's stage. */
export type EventCta =
  | { kind: "joined"; bookingId: string }
  | { kind: "join"; maxGroupSize: number }
  | { kind: "notify"; on: boolean }
  | { kind: "closed" };

export type EventPageView = {
  badge: { label: string; tone: ChipTone; pulse?: boolean };
  /** One line under the title about the queue's stage. */
  status: string;
  stats: { label: string; value: string }[];
  details: { label: string; value: string }[];
  cta: EventCta;
};

export function eventPageView(event: EventPage, nowMs: number): EventPageView {
  const details = [
    { label: "Event starts", value: formatWhen(event.startsAt, nowMs) },
    { label: "Place", value: event.venue },
    { label: "Group size", value: event.maxGroupSize === 1 ? "One person per booking" : `Up to ${event.maxGroupSize} per booking` },
    ...(event.description ? [{ label: "About", value: event.description }] : []),
  ];
  const base = { details, cta: ctaOf(event) };
  const inLine = { label: event.maxGroupSize === 1 ? "People in line" : "Groups in line", value: String(event.inQueue) };

  switch (event.status) {
    case "live":
      return {
        ...base,
        badge: { label: "Live", tone: "lime", pulse: true },
        status: "The event has started and the line is moving.",
        stats: [inLine, { label: "Est. wait", value: event.estWaitMinutes > 0 ? `~${formatMinutes(event.estWaitMinutes)}` : "–" }],
      };
    case "paused":
      return {
        ...base,
        badge: { label: "Paused", tone: "alert" },
        status: "The host paused for a moment. You can still join and keep your place.",
        stats: [inLine, { label: "Est. wait", value: "–" }],
      };
    case "open":
      return {
        ...base,
        badge: { label: "Queue open", tone: "ok" },
        status: "The queue is open. The event has not started yet: join now to keep your place.",
        stats: [inLine, { label: "Starts", value: formatClock(event.startsAt) }],
      };
    case "scheduled":
      return {
        ...base,
        badge: { label: "Not open yet", tone: "neutral" },
        status: event.queueOpensAt
          ? `The host plans to open the queue ${formatDayLabel(event.queueOpensAt, nowMs).toLowerCase()}, ${formatClock(event.queueOpensAt)}.`
          : "The host has not opened the queue yet.",
        stats: [],
      };
    default:
      return { ...base, badge: { label: "Finished", tone: "neutral" }, status: "This event has finished.", stats: [] };
  }
}

function ctaOf(event: EventPage): EventCta {
  if (event.myBookingId) return { kind: "joined", bookingId: event.myBookingId };
  if (acceptsJoins(event.status)) return { kind: "join", maxGroupSize: event.maxGroupSize };
  if (acceptsNotify(event.status)) return { kind: "notify", on: event.notify };
  return { kind: "closed" };
}
