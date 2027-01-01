import type { BookingSummary } from "@equeue/contracts";
import { formatWhen } from "@/lib/format/time";
import type { WithClassName } from "@/types";

export type BookingDetailsProps = WithClassName & { booking: BookingSummary; nowMs: number };

/** Facts about the booking, from the booking itself (nothing live in here). */
export function BookingDetails({ booking, nowMs, className = "" }: BookingDetailsProps) {
  const { event } = booking;
  const rows: [label: string, value: string, mono?: boolean][] = [
    ["Event code", event.code, true],
    ["Venue", event.venue],
    ["Starts", formatWhen(event.startsAt, nowMs)],
    ...(event.maxGroupSize > 1 ? [["Your group", `${booking.partySize} ${booking.partySize === 1 ? "person" : "people"}`] as [string, string]] : []),
    ["Booked", formatWhen(booking.joinedAt, nowMs)],
  ];

  return (
    <section aria-label="Booking details" className={`rounded-3xl border border-line bg-white/[0.03] p-6 ${className}`}>
      <h2 className="font-mono text-[0.7rem] tracking-[0.17em] text-lime/70 uppercase">Your booking</h2>
      <dl className="mt-4 divide-y divide-line">
        {rows.map(([label, value, mono]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`text-right font-semibold ${mono ? "font-mono tracking-widest text-lime" : ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
