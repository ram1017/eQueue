import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivitySwitch } from "@/features/activity/activity-switch";
import { HostedList } from "@/features/activity/hosted-list";
import { JoinedList } from "@/features/activity/joined-list";
import { parseActivityView } from "@/features/activity/views";
import { TicketListSkeleton } from "@/features/home/ticket-list-skeleton";

export const metadata: Metadata = { title: "Activity" };

/**
 * Activity: what you have joined and what you host, behind a Joined / Hosted switch.
 *
 * Nothing here waits before the first boundary: on a tab switch the home layout's boundary is already showing, so a
 * page that awaited `searchParams` or data at the top would keep the previous tab's content on screen until it was
 * done. Instead the page shows a skeleton at once, then reads `?view=`, then the list loads in its own boundary,
 * keyed by view so Joined ↔ Hosted shows the skeleton instead of the other list.
 */
export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <Suspense fallback={<TicketListSkeleton />}>
      <ActivityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ActivityContent({ searchParams }: Pick<PageProps<"/activity">, "searchParams">) {
  const view = parseActivityView((await searchParams).view);

  return (
    <div className="space-y-6">
      <ActivitySwitch active={view} />
      <Suspense key={view} fallback={<TicketListSkeleton />}>
        {view === "hosted" ? <HostedList /> : <JoinedList />}
      </Suspense>
    </div>
  );
}
