import type { EventSummary } from "@equeue/contracts";
import { queueUnit } from "@equeue/domain";
import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { formatDayLabel, formatMinutes, formatClock } from "@/lib/format/time";
import type { Tone, WithClassName } from "@/types";
import { EVENT_STATUS_BADGE } from "./view-models";

/** The fields a card reads. Narrower than `EventSummary`, so any list that has these can use it. */
export type EventCardEvent = Pick<
  EventSummary,
  "code" | "name" | "venue" | "status" | "startsAt" | "inQueue" | "estWaitMinutes" | "maxGroupSize"
>;

export type EventCardProps = WithClassName & { event: EventCardEvent; nowMs: number };

/** What an event card says under the name and in its chip, by status. */
function describe(event: EventCardEvent, nowMs: number): { detail: string; chip: { label: string; tone: Tone } } {
  switch (event.status) {
    case "open":
    case "live":
      return {
        detail: `${event.venue} · ${event.inQueue} ${queueUnit(event.maxGroupSize, event.inQueue)} in queue`,
        chip: { label: `~${formatMinutes(event.estWaitMinutes)}`, tone: "ok" },
      };
    case "scheduled":
      // Saved by the host: visible, not joinable yet (the event page offers "Notify me").
      return {
        detail: `${event.venue} · starts ${formatDayLabel(event.startsAt, nowMs)}, ${formatClock(event.startsAt)}`,
        chip: { label: "Not open yet", tone: "neutral" },
      };
    default:
      return { detail: event.venue, chip: EVENT_STATUS_BADGE[event.status] };
  }
}

export function EventCard({ event, nowMs, className = "" }: EventCardProps) {
  const { detail, chip } = describe(event, nowMs);
  return (
    <Link
      href={`/e/${event.code}`}
      className={`group flex h-full items-center gap-3 rounded-2xl border border-line bg-white/[0.035] p-3 transition duration-300
        hover:-translate-y-0.5 hover:border-lime/40 hover:bg-white/[0.06] motion-reduce:transition-none motion-reduce:hover:translate-y-0
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime ${className}`}
    >
      <span
        aria-hidden
        className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-line bg-gradient-to-br from-lime/15 to-mint/5 text-lime transition group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      >
        <Icon name="ticket" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-bold">{event.name}</span>
        <span className="block truncate text-xs text-muted">{detail}</span>
      </span>
      <Chip tone={chip.tone} className="shrink-0">
        {chip.label}
      </Chip>
    </Link>
  );
}
