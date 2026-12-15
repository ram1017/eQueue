import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { TicketList } from "@/features/home/ticket-list";
import { bookingToTicket } from "@/features/home/view-models";
import { getMyBookings, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Past" };

/** Past: finished bookings, most recent first. */
export default async function PastPage() {
  const bookings = await getMyBookings("past");
  const nowMs = await getRequestTime();

  if (bookings.length === 0) {
    return <EmptyState icon="clock" title="No history yet" description="Queues you have finished will be listed here." />;
  }

  return <TicketList tickets={bookings.map((booking) => bookingToTicket(booking, { tab: "past", nowMs }))} />;
}
