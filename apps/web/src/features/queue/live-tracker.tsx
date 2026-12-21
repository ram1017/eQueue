"use client";

import type { BookingSummary } from "@equeue/contracts";
import { useLiveBooking } from "@/lib/hooks/use-live-booking";
import { BookingDetails } from "./booking-details";
import { LeaveQueueButton } from "./leave-queue-button";
import { QueueHero } from "./queue-hero";
import { QueueLane } from "./queue-lane";
import { bookingToTracker, canLeaveQueue } from "./view-model";

export type LiveTrackerProps = { initial: BookingSummary; nowMs: number };

/** The tracker's moving parts: position, wait, lane and Leave, updated live while the booking is active. */
export function LiveTracker({ initial, nowMs }: LiveTrackerProps) {
  const { booking, connected } = useLiveBooking(initial);
  const tracker = bookingToTracker(booking, nowMs);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="space-y-6">
        <QueueHero title={booking.event.name} venue={booking.event.venue} state={tracker} />
        {!connected && (
          <p role="status" className="text-sm text-muted">
            Reconnecting… your place is safe.
          </p>
        )}
        {tracker.phase === "live" && <QueueLane ahead={tracker.ahead} />}
        {canLeaveQueue(tracker) && <LeaveQueueButton bookingId={booking.id} state={tracker} />}
      </div>
      <BookingDetails booking={booking} nowMs={nowMs} className="lg:self-start" />
    </div>
  );
}
