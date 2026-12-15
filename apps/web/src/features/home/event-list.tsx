import { staggerStyle } from "@/lib/ui/stagger";
import type { WithClassName } from "@/types";
import { EventCard, type EventCardProps } from "./event-card";

export type EventListProps = WithClassName & {
  events: readonly (EventCardProps["event"] & { id: string })[];
  nowMs: number;
};

export function EventList({ events, nowMs, className = "" }: EventListProps) {
  return (
    <ul className={`grid gap-3 @2xl:grid-cols-2 ${className}`}>
      {events.map((event, index) => (
        <li key={event.id} className="animate-fade-up motion-reduce:animate-none" style={staggerStyle(index)}>
          <EventCard event={event} nowMs={nowMs} />
        </li>
      ))}
    </ul>
  );
}
