import { EmptyState } from "@/components/ui/empty-state";
import { SectionLabel } from "@/components/ui/section-label";
import { EventList } from "@/features/home/event-list";
import { TicketList } from "@/features/home/ticket-list";
import { bookingToTicket } from "@/features/home/view-models";
import { getMyBookings, getNotifyEvents, getRequestTime } from "@/lib/api";
import { joinedSections } from "./views";

/**
 * Activity › Joined: queues you are in, then events you asked to hear about ("Notify me"; ones that have
 * opened since show it and can be joined), then served and other finished ones.
 */
export async function JoinedList() {
  const [upcoming, past, notify, nowMs] = await Promise.all([
    getMyBookings("upcoming"),
    getMyBookings("past"),
    getNotifyEvents(),
    getRequestTime(),
  ]);
  const [coming, history] = [
    joinedSections(upcoming.map((booking) => bookingToTicket(booking, { tab: "upcoming", nowMs })), []),
    joinedSections([], past.map((booking) => bookingToTicket(booking, { tab: "past", nowMs }))),
  ];

  if (coming.length === 0 && notify.length === 0 && history.length === 0) {
    return <EmptyState icon="clock" title="Nothing yet" description="Queues you join, and events you ask to hear about, show up here." />;
  }

  return (
    <div className="space-y-8">
      {coming.map((section) => (
        <section key={section.key}>
          <SectionLabel>{section.label}</SectionLabel>
          <TicketList tickets={section.items} className="mt-3" />
        </section>
      ))}
      {notify.length > 0 && (
        <section>
          <SectionLabel>Waiting to open</SectionLabel>
          <EventList events={notify} nowMs={nowMs} className="mt-3" />
        </section>
      )}
      {history.map((section) => (
        <section key={section.key}>
          <SectionLabel>{section.label}</SectionLabel>
          <TicketList tickets={section.items} className="mt-3" />
        </section>
      ))}
    </div>
  );
}
