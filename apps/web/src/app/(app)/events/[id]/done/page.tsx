import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { ShareActions } from "@/features/events/share-actions";
import { getHostedEvent, getRequestTime } from "@/lib/api";
import { formatClock, formatDayLabel } from "@/lib/format/time";

export const metadata: Metadata = { title: "Event created" };

/** After creating: the code to share, big, with copy and share. A draft has nothing to share yet. */
export default async function EventCreatedPage({ params }: PageProps<"/events/[id]/done">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();
  const event = await getHostedEvent(id);
  if (!event) notFound();
  if (event.status === "draft") redirect("/activity?view=hosted");
  const nowMs = await getRequestTime();

  return (
    <div className="mx-auto max-w-md space-y-8 pt-4 text-center">
      <div className="animate-fade-up motion-reduce:animate-none">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-lime/10 text-2xl text-lime ring-1 ring-lime/30">
          ✓
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight">You&apos;re live</h1>
        <p className="mt-2 text-muted">
          {event.name} · {formatDayLabel(event.startsAt, nowMs)}, {formatClock(event.startsAt)}
        </p>
      </div>

      <div className="rounded-3xl border border-line bg-white/[0.03] p-6">
        <p className="font-mono text-[0.7rem] tracking-[0.17em] text-muted uppercase">Event code</p>
        <p className="mt-3 pl-[0.35em] font-mono text-5xl font-medium tracking-[0.35em] text-lime-soft">{event.code}</p>
        <p className="mt-4 text-sm text-muted">Visitors enter this code on eQueue, or open your link, to join the queue.</p>
      </div>

      <ShareActions code={event.code} name={event.name} />

      {/* TODO(F5): "Open host console" once /host/[eventId] exists. */}
      <ButtonLink href="/activity?view=hosted" wide>
        Go to my events
      </ButtonLink>
    </div>
  );
}
