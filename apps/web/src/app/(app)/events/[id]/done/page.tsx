import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { QrCode } from "@/components/ui/qr-code";
import { ShareActions } from "@/features/events/share-actions";
import { getHostedEvent, getRequestTime } from "@/lib/api";
import { formatClock, formatDayLabel } from "@/lib/format/time";
import { requestOrigin } from "@/lib/request-origin";

export const metadata: Metadata = { title: "Event created" };

/**
 * After creating: the code to share, big, its QR (opens the event page), with copy and share. Queue open now: "Queue is open".
 * Saved for later: "Event saved", with the planned opening time. A draft has nothing to share yet.
 */
export default async function EventCreatedPage({ params }: PageProps<"/events/[id]/done">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();
  const event = await getHostedEvent(id);
  if (!event) notFound();
  if (event.status === "draft") redirect("/activity?view=hosted");
  const nowMs = await getRequestTime();
  const queueOpen = event.status === "open" || event.status === "live";
  const planned = event.queueOpensAt;
  const link = `${await requestOrigin()}/e/${event.code}`;

  return (
    <div className="mx-auto max-w-md space-y-8 pt-4 text-center">
      <div className="animate-fade-up motion-reduce:animate-none">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-lime/10 text-2xl text-lime ring-1 ring-lime/30">
          ✓
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">{queueOpen ? "Queue is open" : "Event saved"}</h1>
        <p className="mt-2 text-muted">
          {event.name} · starts {formatDayLabel(event.startsAt, nowMs)}, {formatClock(event.startsAt)}
        </p>
        {!queueOpen && (
          <p className="mt-1 text-sm text-muted">
            {planned
              ? `Planned to open the queue ${formatDayLabel(planned, nowMs)}, ${formatClock(planned)}. Open it from the event when you are ready.`
              : "Open the queue from the event when you are ready."}
          </p>
        )}
      </div>

      <div className="rounded-3xl border border-line bg-white/[0.03] p-6">
        <p className="font-mono text-[0.7rem] tracking-[0.17em] text-muted uppercase">Event code</p>
        <p className="mt-3 pl-[0.35em] font-mono text-5xl font-medium tracking-[0.35em] text-lime-soft">{event.code}</p>
        <QrCode value={link} label={`QR code for ${event.name}, opens ${link}`} className="mx-auto mt-5 size-44 sm:size-52" />
        <p className="mt-4 text-sm text-muted">
          {queueOpen
            ? "Visitors enter this code on eQueue, scan the QR or open your link to join the queue."
            : "Share it now: visitors can join once you open the queue."}
        </p>
      </div>

      <ShareActions code={event.code} name={event.name} />

      <ButtonLink href={`/host/${event.id}`} wide>
        Manage event
      </ButtonLink>
    </div>
  );
}
