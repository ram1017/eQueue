import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateEventForm } from "@/features/events/create-event-form-view";
import { getRequestTime } from "@/lib/api";
import { dateKey } from "@/lib/format/time";

export const metadata: Metadata = { title: "Create event" };

/** The form needs today's date (earliest pick), which waits for the request: it streams in under the header. */
async function FormWithToday() {
  return <CreateEventForm today={dateKey(await getRequestTime())} />;
}

/** Create event: one card, one column, centred on wide screens. */
export default function CreateEventPage() {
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
          <h1 className="font-display text-2xl font-semibold tracking-tight">Create event</h1>
          <p className="text-sm text-muted">You get a code and link to share when it is created.</p>
        </div>
      </header>

      <div className="rounded-3xl border border-line bg-white/[0.03] p-5 sm:p-8">
        <Suspense fallback={<Skeleton className="h-[42rem]" />}>
          <FormWithToday />
        </Suspense>
      </div>
    </div>
  );
}
