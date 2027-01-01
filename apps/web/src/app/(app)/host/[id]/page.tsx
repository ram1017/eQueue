import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { SectionLabel } from "@/components/ui/section-label";
import { HOST_STATUS_BADGE } from "@/features/home/view-models";
import { AdmitPeople } from "@/features/host/admit-people";
import { HostLiveRefresh } from "@/features/host/host-live-refresh";
import { HostSecondaryActions } from "@/features/host/host-secondary-actions";
import { HostStepButton } from "@/features/host/host-step-button";
import { QueueList } from "@/features/host/queue-list";
import { hostPageView } from "@/features/host/view-model";
import { getHostedEvent, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Manage event" };

/**
 * One hosted event. The next step sits at the top: Saved -> Open queue, Queued -> Start event, Live -> Next (with
 * No-show, Pause and Close below it, and Remove on each row), Paused -> Resume. Then numbers, the queue, and the
 * event's details. The page stays live while the event runs. A draft opens the form instead.
 */
export default async function HostEventPage({ params }: PageProps<"/host/[id]">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();
  const event = await getHostedEvent(id);
  if (!event) notFound();
  if (event.status === "draft") redirect(`/events/${event.id}/edit`);
  const view = hostPageView(event, await getRequestTime());
  const badge = HOST_STATUS_BADGE[event.status];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {view.live && <HostLiveRefresh eventId={event.id} />}

      <header className="flex items-start gap-3">
        <Link
          href="/activity?view=hosted"
          aria-label="Back to my events"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line transition hover:border-lime/40 hover:text-lime motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <Icon name="chevron-left" className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-semibold tracking-tight">{event.name}</h1>
            <Chip tone={badge.tone} pulse={badge.pulse}>
              {badge.label}
            </Chip>
          </div>
          <p className="mt-0.5 text-sm text-muted">
            Code <span className="font-mono text-text">{event.code}</span> · {event.venue}
          </p>
        </div>
      </header>

      {/* The next step, always first. */}
      <section
        aria-labelledby="next-step"
        className={`rounded-3xl border p-5 sm:p-6 ${view.action ? "border-lime/30 bg-white/[0.04]" : "border-line bg-white/[0.03]"}`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 id="next-step" className="font-display text-xl font-semibold tracking-tight">
              {view.headline}
            </h2>
            {view.nowServing && (
              <p className="mt-2 flex items-baseline gap-3">
                <span className="font-display text-3xl font-semibold text-lime-soft">{view.nowServing.name}</span>
                <span className="text-sm text-muted">{view.nowServing.partySize} {view.nowServing.partySize === 1 ? "person" : "people"}</span>
              </p>
            )}
            {view.nowServing && view.admit && (
              // A new party starts with fresh ticks.
              <AdmitPeople
                key={view.nowServing.bookingId}
                eventId={event.id}
                bookingId={view.nowServing.bookingId}
                name={view.nowServing.name}
                admit={view.admit}
              />
            )}
            <p className="mt-1 text-sm text-muted">{view.body}</p>
          </div>
          {view.action && <HostStepButton eventId={event.id} kind={view.action.kind} label={view.action.label} />}
        </div>
        {view.secondary.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <HostSecondaryActions eventId={event.id} actions={view.secondary} />
          </div>
        )}
      </section>

      {view.stats.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {view.stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-line bg-white/[0.03] p-4">
              <dt className="font-mono text-[0.7rem] tracking-[0.17em] text-muted uppercase">{stat.label}</dt>
              <dd className="mt-1 font-display text-2xl font-semibold tracking-tight">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {view.showQueue && (
          <section aria-labelledby="queue-title">
            <SectionLabel>
              <span id="queue-title">In the queue</span>
            </SectionLabel>
            <div className="mt-3">
              <QueueList event={event} canRemove={view.canRemove} />
            </div>
          </section>
        )}

        <section aria-labelledby="details-title" className={view.showQueue ? "" : "lg:col-span-2"}>
          <SectionLabel>
            <span id="details-title">Event details</span>
          </SectionLabel>
          <dl className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {view.details.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-sm text-muted">{row.label}</dt>
                <dd className="text-sm sm:text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
