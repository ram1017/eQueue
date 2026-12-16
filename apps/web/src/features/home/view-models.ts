import type { BookingSummary, BookingTab, DiscoverEvent, EventStatus, EventSummary } from "@equeue/contracts";
import { acceptsJoins } from "@equeue/domain";
import { BOOKING_OUTCOME } from "@/config/booking";
import { formatClock, formatClockParts, formatDayLabel, formatMinutes, formatWhen } from "@/lib/format/time";
import type { TicketBadge, TicketData } from "@/types";

/** Chip shown for each event status, on host tickets and event cards. */
export const EVENT_STATUS_BADGE: Record<EventStatus, TicketBadge> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Scheduled", tone: "neutral" },
  open: { label: "Open", tone: "ok" },
  live: { label: "Live", tone: "lime", pulse: true },
  paused: { label: "Paused", tone: "alert" },
  closed: { label: "Closed", tone: "neutral" },
};

/** The host's words for the same statuses: saved, queued (people joining), live (serving). */
export const HOST_STATUS_BADGE: Record<EventStatus, TicketBadge> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Saved", tone: "neutral" },
  open: { label: "Queued", tone: "ok" },
  live: { label: "Live", tone: "lime", pulse: true },
  paused: { label: "Paused", tone: "alert" },
  closed: { label: "Finished", tone: "neutral" },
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

  const href = `/queue/${booking.id}`;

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
  const whenLine = `${event.venue} · ${formatWhen(event.startsAt, nowMs)}`;
  const badge: TicketBadge = highlighted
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

/** An event the user hosts, as a ticket card under Activity › Hosted. A draft opens the form; the rest, the host page. */
export function hostEventToTicket(event: HostEventSource, nowMs: number): TicketData {
  const notOpen = event.status === "draft" || event.status === "scheduled";
  return {
    id: event.id,
    title: event.name,
    subtitle: `Code ${event.code} · ${formatDayLabel(event.startsAt, nowMs)}`,
    figure: notOpen ? "–" : String(event.inQueue),
    figureCaption: event.status === "draft" ? "draft" : notOpen ? "not open" : "waiting",
    badge: HOST_STATUS_BADGE[event.status],
    href: event.status === "draft" ? `/events/${event.id}/edit` : `/host/${event.id}`,
  };
}

export type HostedGroup<T extends Pick<EventSummary, "status" | "startsAt">> = {
  key: "live" | "queued" | "saved" | "drafts" | "finished";
  label: string;
  events: T[];
};

const HOSTED_GROUP: Record<EventStatus, HostedGroup<EventSummary>["key"]> = {
  live: "live",
  paused: "live",
  open: "queued",
  scheduled: "saved",
  draft: "drafts",
  closed: "finished",
};

/** Activity › Hosted: Live (serving), Queued (people joining), Saved, Drafts, Finished. Empty groups are dropped. */
export function groupHostedEvents<T extends Pick<EventSummary, "status" | "startsAt">>(events: readonly T[]): HostedGroup<T>[] {
  const groups: HostedGroup<T>[] = [
    { key: "live", label: "Live", events: [] },
    { key: "queued", label: "Queued", events: [] },
    { key: "saved", label: "Saved", events: [] },
    { key: "drafts", label: "Drafts", events: [] },
    { key: "finished", label: "Finished", events: [] },
  ];
  const byStart = (a: T, b: T) => Date.parse(a.startsAt) - Date.parse(b.startsAt);
  for (const event of [...events].sort(byStart)) {
    groups.find((group) => group.key === HOSTED_GROUP[event.status])!.events.push(event);
  }
  groups[4].events.reverse(); // most recent finished first
  return groups.filter((group) => group.events.length > 0);
}

/** What a discovery card shows. */
export type DiscoverCard = {
  id: string;
  href: string;
  title: string;
  /** Venue and day. */
  subtitle: string;
  /** Queue now, or when it opens. */
  detail: string;
  badge: TicketBadge;
};

const DISCOVER_BADGE: Record<DiscoverEvent["reason"], TicketBadge> = {
  trending: { label: "Trending", tone: "ok" },
  nearby: { label: "Nearby", tone: "neutral" },
};

/** A suggested event, as a card in "A queue you don't want to miss". */
export function discoverToCard(event: DiscoverEvent, nowMs: number): DiscoverCard {
  const live = acceptsJoins(event.status);
  return {
    id: event.id,
    href: `/e/${event.code}`,
    title: event.name,
    subtitle: `${event.venue} · ${formatDayLabel(event.startsAt, nowMs)}`,
    detail: live
      ? `${event.inQueue} in queue · ~${formatMinutes(event.estWaitMinutes)}`
      : `Opens ${formatClock(event.startsAt)}`,
    badge: live ? { ...DISCOVER_BADGE[event.reason], pulse: true } : DISCOVER_BADGE[event.reason],
  };
}
