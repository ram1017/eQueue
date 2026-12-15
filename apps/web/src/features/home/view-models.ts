import type { BookingStatus, BookingSummary, BookingTab, EventStatus, EventSummary } from "@equeue/contracts";
import { formatClock, formatClockParts, formatDayLabel, formatMinutes, formatWhen } from "@/lib/format/time";
import type { TicketBadge, TicketData, Tone } from "@/types";

/** Chip shown for each event status, on host tickets and event cards. */
export const EVENT_STATUS_BADGE: Record<EventStatus, TicketBadge> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Scheduled", tone: "neutral" },
  open: { label: "Open", tone: "ok" },
  paused: { label: "Paused", tone: "alert" },
  closed: { label: "Closed", tone: "neutral" },
};

/** How a finished booking reads on the Past tab. Typed as a full Record so a new status cannot be forgotten. */
const BOOKING_OUTCOME: Record<BookingStatus, { figure: string; caption: string; label: string; tone: Tone }> = {
  served: { figure: "✓", caption: "served", label: "Served", tone: "ok" },
  no_show: { figure: "–", caption: "no-show", label: "No-show", tone: "alert" },
  left: { figure: "–", caption: "left", label: "Left", tone: "neutral" },
  waiting: { figure: "…", caption: "waiting", label: "Waiting", tone: "neutral" },
  called: { figure: "!", caption: "called", label: "Called", tone: "lime" },
};

export type BookingTicketContext = {
  tab: BookingTab;
  nowMs: number;
  /** Accent the ticket that needs attention first. */
  highlighted?: boolean;
};

/** A booking as a ticket card. All wording and formatting rules for the home tabs live here. */
export function bookingToTicket(booking: BookingSummary, { tab, nowMs, highlighted }: BookingTicketContext): TicketData {
  const { event } = booking;
  const base = { id: booking.id, title: event.name, highlighted };

  if (tab === "past") {
    const outcome = BOOKING_OUTCOME[booking.status];
    return {
      ...base,
      subtitle: `${event.venue} · ${formatDayLabel(event.startsAt, nowMs)}`,
      figure: outcome.figure,
      figureCaption: outcome.caption,
      badge: { label: outcome.label, tone: outcome.tone },
    };
  }

  const href = `/bookings/${booking.id}`;

  // Booked for later: the queue has not started, so there is no position yet. Show the start time.
  if (booking.ahead === null) {
    const { time, period } = formatClockParts(event.startsAt);
    return {
      ...base,
      href,
      subtitle: `${event.venue} · ${formatClock(event.startsAt)}`,
      figure: time,
      figureCaption: period,
      badge: booking.reminder ? { label: "Reminder on", tone: "ok" } : { label: "Reminder off", tone: "neutral" },
    };
  }

  if (booking.status === "called") {
    return {
      ...base,
      href,
      highlighted: true,
      subtitle: `${event.venue} · ${formatWhen(event.startsAt, nowMs)}`,
      figure: "Now",
      figureCaption: "your turn",
      badge: { label: "Your turn", tone: "lime", pulse: true },
    };
  }

  const eta = booking.etaMinutes === null ? "" : ` · ~${formatMinutes(booking.etaMinutes)}`;
  const whenLine =
    tab === "scheduled" && booking.arriveBy
      ? `${event.venue} · arrive by ${formatClock(booking.arriveBy)}`
      : `${event.venue} · ${formatWhen(event.startsAt, nowMs)}`;
  const badge: TicketBadge =
    tab === "scheduled"
      ? { label: "Track ›", tone: "lime" }
      : highlighted
        ? { label: "Live", tone: "lime", pulse: true }
        : { label: "Waiting", tone: "neutral" };

  return {
    ...base,
    href,
    subtitle: whenLine,
    figure: String(booking.ahead),
    figureCaption: `ahead${eta}`,
    badge,
  };
}

/** The part of an event a host ticket needs. */
export type HostEventSource = Omit<EventSummary, "estWaitMinutes" | "maxGroupSize">;

/** An event the user hosts, as a ticket card on the Create tab. */
export function hostEventToTicket(event: HostEventSource, nowMs: number): TicketData {
  const isDraft = event.status === "draft";
  return {
    id: event.id,
    title: event.name,
    subtitle: `Code ${event.code} · ${formatDayLabel(event.startsAt, nowMs)}`,
    figure: isDraft ? "–" : String(event.inQueue),
    figureCaption: isDraft ? "draft" : "waiting",
    badge: EVENT_STATUS_BADGE[event.status],
    href: `/host/${event.id}`,
  };
}
