import type { BookingSummary, DiscoverEvent } from "@equeue/contracts";
import { acceptsJoins, queueUnit } from "@equeue/domain";
import type { ChipTone } from "@/components/chip";
import { dateKey, formatClock, formatDayLabel, formatMinutes, formatWhen, groupByDay } from "@/lib/format/time";

/** The Home tab's words, the same as the web's (apps/web/src/features/home/view-models.ts). */

export type Badge = { label: string; tone: ChipTone; /** Pulsing dot, for live status. */ pulse?: boolean };

export type TicketData = {
  id: string;
  title: string;
  subtitle: string;
  /** The big number on the right: people ahead, or the place in line. */
  figure: string;
  figureCaption: string;
  badge: Badge;
  /** Lime edge for the ticket that needs attention first. */
  highlighted: boolean;
};

/** A booking still in line, as a ticket card. */
export function bookingToTicket(booking: BookingSummary, nowMs: number, highlighted = false): TicketData {
  const { event } = booking;
  const base = { id: booking.id, title: event.name, highlighted };

  if (booking.status === "called") {
    return {
      ...base,
      highlighted: true,
      subtitle: `${event.venue} · ${formatWhen(event.startsAt, nowMs)}`,
      figure: "Now",
      figureCaption: "your turn",
      badge: { label: "Your turn", tone: "lime", pulse: true },
    };
  }

  const ahead = booking.ahead ?? 0;
  // Queued: joined, but the host is not serving. A place in line, no countdown and no wait yet.
  if (event.status !== "live") {
    return {
      ...base,
      subtitle: `${event.venue} · starts ${formatWhen(event.startsAt, nowMs)}`,
      figure: `#${ahead + 1}`,
      figureCaption: "in line · not started",
      badge: { label: "Queued", tone: "ok" },
    };
  }
  // Live: people ahead and, when the pace is known, the wait.
  // The wait has its own line: next to "groups ahead" it would squeeze the event's name on a phone.
  const eta = booking.etaMinutes === null ? "" : `\n~${formatMinutes(booking.etaMinutes)}`;
  return {
    ...base,
    subtitle: `${event.venue} · ${formatWhen(event.startsAt, nowMs)}`,
    figure: String(ahead),
    figureCaption: `${queueUnit(event.maxGroupSize, ahead)} ahead${eta}`,
    badge: { label: "Live", tone: "lime", pulse: true },
  };
}

export type TicketGroup = { key: string; label: string; tickets: TicketData[] };

/** Every queue you are in, by day. The very first ticket is the one to watch, if its event is already live. */
export function upcomingGroups(bookings: readonly BookingSummary[], nowMs: number): TicketGroup[] {
  const today = dateKey(nowMs);
  return groupByDay(bookings, (booking) => booking.event.startsAt, nowMs).map((group, groupIndex) => ({
    key: group.key,
    label: group.key === today ? `${group.label} · in queue` : group.label,
    tickets: group.items.map((booking, index) =>
      bookingToTicket(booking, nowMs, groupIndex === 0 && index === 0 && booking.event.status === "live"),
    ),
  }));
}

/** What a suggestion card shows. */
export type DiscoverCard = { id: string; code: string; title: string; subtitle: string; detail: string; badge: Badge };

const DISCOVER_BADGE: Record<DiscoverEvent["reason"], Badge> = {
  trending: { label: "Trending", tone: "ok" },
  nearby: { label: "Nearby", tone: "neutral" },
  soon: { label: "Opening soon", tone: "neutral" },
};

/** "800 m away", "3.4 km away". */
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m away` : `${km.toFixed(1)} km away`;
}

/** A suggested event, as a card in "A queue you don't want to miss". */
export function discoverToCard(event: DiscoverEvent, nowMs: number): DiscoverCard {
  const joinable = acceptsJoins(event.status);
  return {
    id: event.id,
    code: event.code,
    title: event.name,
    subtitle: `${event.venue} · ${event.distanceKm === undefined ? formatDayLabel(event.startsAt, nowMs) : formatDistance(event.distanceKm)}`,
    detail: joinable
      ? `${event.inQueue} ${queueUnit(event.maxGroupSize, event.inQueue)} in queue · ~${formatMinutes(event.estWaitMinutes)}`
      : `Queue not open yet · starts ${formatClock(event.startsAt)}`,
    badge: joinable ? { ...DISCOVER_BADGE[event.reason], pulse: true } : DISCOVER_BADGE[event.reason],
  };
}
