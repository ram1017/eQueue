import { EmptyState } from "@/components/ui/empty-state";
import { SectionLabel } from "@/components/ui/section-label";
import { TicketList } from "@/features/home/ticket-list";
import { bookingToTicket } from "@/features/home/view-models";
import { getMyBookings, getRequestTime } from "@/lib/api";
import { joinedSections } from "./views";

/** Activity › Joined: queues still to come first, then served and other finished ones. */
export async function JoinedList() {
  const [upcoming, past, nowMs] = await Promise.all([
    getMyBookings("upcoming"),
    getMyBookings("past"),
    getRequestTime(),
  ]);
  const sections = joinedSections(
    upcoming.map((booking) => bookingToTicket(booking, { tab: "upcoming", nowMs })),
    past.map((booking) => bookingToTicket(booking, { tab: "past", nowMs })),
  );

  if (sections.length === 0) {
    return <EmptyState icon="clock" title="Nothing yet" description="Queues you join will be listed here." />;
  }

  return (
    <div className="space-y-8">
      {sections.map((section) => (
        <section key={section.key}>
          <SectionLabel>{section.label}</SectionLabel>
          <TicketList tickets={section.items} className="mt-3" />
        </section>
      ))}
    </div>
  );
}
