import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionLabel } from "@/components/ui/section-label";
import { EventList } from "@/features/home/event-list";
import { TicketList } from "@/features/home/ticket-list";
import { bookingToTicket } from "@/features/home/view-models";
import { getMyBookings, getRequestTime, searchEvents } from "@/lib/api";

export const metadata: Metadata = { title: "Home" };

/** Upcoming: today's queues, then events open to join right now. */
export default async function UpcomingPage() {
  const [bookings, openEvents] = await Promise.all([getMyBookings("upcoming"), searchEvents()]);
  const nowMs = await getRequestTime();

  const tickets = bookings.map((booking, index) =>
    bookingToTicket(booking, { tab: "upcoming", nowMs, highlighted: index === 0 }),
  );
  const alreadyIn = new Set(bookings.map((booking) => booking.event.id));
  const joinable = openEvents.filter((event) => !alreadyIn.has(event.id));

  return (
    <div className="space-y-8">
      {tickets.length > 0 ? (
        <TicketList tickets={tickets} />
      ) : (
        <EmptyState
          icon="ticket"
          title="No active queues"
          description="Enter an event code to join one, or pick an event that is open now."
        />
      )}

      {joinable.length > 0 && (
        <section>
          <SectionLabel>Open now</SectionLabel>
          <EventList events={joinable} nowMs={nowMs} className="mt-3" />
        </section>
      )}
    </div>
  );
}
