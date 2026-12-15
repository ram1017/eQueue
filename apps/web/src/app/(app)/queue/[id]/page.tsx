import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { BookingDetails } from "@/features/queue/booking-details";
import { LeaveQueueButton } from "@/features/queue/leave-queue-button";
import { QueueHero } from "@/features/queue/queue-hero";
import { QueueLane } from "@/features/queue/queue-lane";
import { bookingToTracker, canLeaveQueue } from "@/features/queue/view-model";
import { getBooking, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Queue tracker" };

/**
 * Queue tracker for one booking. Live numerals and the lane once the queue is running;
 * before it starts, the start time takes the place of "Live".
 * TODO(F4): replace the one-off fetch with `useLiveBooking` (SSE) so the numbers move on their own.
 */
export default async function QueuePage({ params }: PageProps<"/queue/[id]">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();

  const booking = await getBooking(id);
  if (!booking) notFound();
  const nowMs = await getRequestTime();
  const tracker = bookingToTracker(booking, nowMs);

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <Link
          href="/scheduled"
          aria-label="Back to scheduled"
          className="flex size-11 items-center justify-center rounded-full border border-line transition hover:border-lime/40 hover:text-lime motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <Icon name="chevron-left" className="size-5" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Queue tracker</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-6">
          <QueueHero title={booking.event.name} venue={booking.event.venue} state={tracker} />
          {tracker.phase === "live" && <QueueLane ahead={tracker.ahead} />}
          {canLeaveQueue(tracker) && <LeaveQueueButton bookingId={booking.id} state={tracker} />}
        </div>
        <BookingDetails booking={booking} nowMs={nowMs} className="lg:self-start" />
      </div>
    </div>
  );
}
