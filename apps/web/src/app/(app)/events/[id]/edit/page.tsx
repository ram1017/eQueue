import { IdSchema } from "@equeue/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { CreateEventForm } from "@/features/events/create-event-form-view";
import { hostEventToFormValues } from "@/features/events/create-event-form";
import { getHostedEvent, getRequestTime } from "@/lib/api";
import { dateKey } from "@/lib/format/time";

export const metadata: Metadata = { title: "Edit draft" };

/** A draft, back in the create form with everything the host already entered. Only drafts are edited here. */
export default async function EditDraftPage({ params }: PageProps<"/events/[id]/edit">) {
  const { id } = await params;
  if (!IdSchema.safeParse(id).success) notFound();
  const event = await getHostedEvent(id);
  if (!event) notFound();
  if (event.status !== "draft") redirect(`/host/${event.id}`);
  const today = dateKey(await getRequestTime());

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex items-center gap-3">
        <Link
          href="/activity?view=hosted"
          aria-label="Back to my events"
          className="flex size-11 items-center justify-center rounded-full border border-line transition hover:border-lime/40 hover:text-lime motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <Icon name="chevron-left" className="size-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Finish your draft</h1>
          <p className="text-sm text-muted">Code {event.code} stays the same when you create it.</p>
        </div>
      </header>

      <div className="rounded-3xl border border-line bg-white/[0.03] p-5 sm:p-8">
        <CreateEventForm today={today} draft={{ id: event.id, values: hostEventToFormValues(event) }} />
      </div>
    </div>
  );
}
