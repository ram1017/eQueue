import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { LiveTracker } from "@/features/queue/live-tracker";
import { getBooking, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Queue tracker" };

/**
 * Queue tracker for one booking. Live numerals and the lane once the queue is running;
 * before it starts, the start time takes the place of "Live". Rendered here first, then kept live by `LiveTracker`.
 */
export default async function QueuePage({ params }: PageProps<"/queue/[id]">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();

  const booking = await getBooking(id);
  if (!booking) notFound();
  const nowMs = await getRequestTime();

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <Link
          href="/"
          aria-label="Back to home"
          className="flex size-11 items-center justify-center rounded-full border border-line transition hover:border-lime/40 hover:text-lime motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <Icon name="chevron-left" className="size-5" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Queue tracker</h1>
      </header>

      {/* Keyed by booking and status: a server refresh (e.g. after leaving) starts the live view afresh. */}
      <LiveTracker key={`${booking.id}:${booking.status}`} initial={booking} nowMs={nowMs} />
    </div>
  );
}
