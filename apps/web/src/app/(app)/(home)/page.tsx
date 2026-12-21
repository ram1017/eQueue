import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionLabel } from "@/components/ui/section-label";
import { TicketList } from "@/features/home/ticket-list";
import { TicketListSkeleton } from "@/features/home/ticket-list-skeleton";
import { bookingToTicket } from "@/features/home/view-models";
import { getMyBookings, getRequestTime } from "@/lib/api";
import { dateKey, groupByDay } from "@/lib/format/time";

export const metadata: Metadata = { title: "Home" };

/**
 * Upcoming: every queue you have joined and not finished, grouped by day: Live ones move, Queued ones wait for the host.
 * Its own Suspense boundary, for client navigations from Activity or Search (see the Activity page).
 */
export default function UpcomingPage() {
  return (
    <Suspense fallback={<TicketListSkeleton />}>
      <UpcomingList />
    </Suspense>
  );
}

async function UpcomingList() {
  const bookings = await getMyBookings("upcoming");
  const nowMs = await getRequestTime();
  const groups = groupByDay(bookings, (booking) => booking.event.startsAt, nowMs);
  const today = dateKey(nowMs);

  if (groups.length === 0) {
    return (
      <EmptyState
        icon="ticket"
        title="No queues yet"
        description="Enter an event code above to join one. It will show up here."
      />
    );
  }

  return (
    <div className="space-y-8">
      {groups.map((group, groupIndex) => {
        const tickets = group.items.map((booking, index) =>
          bookingToTicket(booking, {
            tab: "upcoming",
            nowMs,
            // The first booking is the one to watch, if its event is already live.
            highlighted: groupIndex === 0 && index === 0 && booking.event.status === "live",
          }),
        );
        return (
          <section key={group.key}>
            <SectionLabel>{group.key === today ? `${group.label} · in queue` : group.label}</SectionLabel>
            <TicketList tickets={tickets} className="mt-3" />
          </section>
        );
      })}
    </div>
  );
}
