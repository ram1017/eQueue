import { isEventCode, normalizeEventCode } from "@equeue/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { JoinForm } from "@/features/event/join-form";
import { NotifyButton } from "@/features/event/notify-button";
import { eventPageView } from "@/features/event/view-model";
import { getEventPage, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Event" };

/**
 * An event, as a visitor finds it by code, link or search. What they can do follows the host's stage:
 * saved -> Notify me; queue open or live -> Join; already in -> Open tracker; finished -> nothing.
 */
export default async function EventPage({ params }: PageProps<"/e/[code]">) {
  const code = normalizeEventCode((await params).code);
  if (!isEventCode(code)) notFound();
  const event = await getEventPage(code);
  if (!event) notFound();
  const view = eventPageView(event, await getRequestTime());

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex items-start gap-3">
        <Link
          href="/"
          aria-label="Back to home"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line transition hover:border-lime/40 hover:text-lime motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <Icon name="chevron-left" className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <Chip tone={view.badge.tone} pulse={view.badge.pulse}>
            {view.badge.label}
          </Chip>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">{event.name}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {event.venue} · Code <span className="font-mono text-text">{event.code}</span>
          </p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <p className="rounded-2xl border border-line bg-white/[0.03] px-4 py-3 text-sm">{view.status}</p>

          {view.stats.length > 0 && (
            <dl className="grid grid-cols-2 gap-3">
              {view.stats.map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-line bg-white/[0.03] p-4">
                  <dt className="font-mono text-[0.7rem] tracking-[0.17em] text-muted uppercase">{stat.label}</dt>
                  <dd className="mt-1 font-display text-3xl font-semibold tracking-tight">{stat.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <dl className="divide-y divide-line rounded-2xl border border-line">
            {view.details.map((row) => (
              <div key={row.label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-sm text-muted">{row.label}</dt>
                <dd className="text-sm sm:text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* The one thing to do, beside the details on wide screens, under them on phones. */}
        <aside className="h-fit rounded-3xl border border-line bg-white/[0.04] p-5 lg:sticky lg:top-24">
          {view.cta.kind === "join" && <JoinForm eventId={event.id} maxGroupSize={view.cta.maxGroupSize} />}
          {view.cta.kind === "notify" && <NotifyButton eventId={event.id} code={event.code} on={view.cta.on} />}
          {view.cta.kind === "joined" && (
            <div className="space-y-3 text-center">
              <p className="text-sm text-muted">You are in this queue.</p>
              <ButtonLink href={`/queue/${view.cta.bookingId}`} wide>
                Open my place
              </ButtonLink>
            </div>
          )}
          {view.cta.kind === "closed" && <p className="text-center text-sm text-muted">This queue is closed.</p>}
        </aside>
      </div>
    </div>
  );
}
