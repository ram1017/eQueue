import { Ticket } from "@/components/ui/ticket";
import { staggerStyle } from "@/lib/ui/stagger";
import type { TicketData, WithClassName } from "@/types";

export type TicketListProps = WithClassName & { tickets: readonly TicketData[] };

/** Tickets that enter one after another. Two columns once their container is wide enough. */
export function TicketList({ tickets, className = "" }: TicketListProps) {
  return (
    <ul className={`grid gap-3 @2xl:grid-cols-2 ${className}`}>
      {tickets.map(({ id, ...ticket }, index) => (
        <li key={id} className="animate-fade-up motion-reduce:animate-none" style={staggerStyle(index)}>
          <Ticket {...ticket} />
        </li>
      ))}
    </ul>
  );
}
