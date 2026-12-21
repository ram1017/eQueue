import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivitySwitch } from "@/features/activity/activity-switch";
import { HostedList } from "@/features/activity/hosted-list";
import { JoinedList } from "@/features/activity/joined-list";
import { parseActivityView } from "@/features/activity/views";
import { TicketListSkeleton } from "@/features/home/ticket-list-skeleton";

export const metadata: Metadata = { title: "Activity" };

/**
 * Activity: what you have joined and what you host, behind a Joined / Hosted switch. The list loads in its own
 * Suspense boundary: on a client navigation (from Upcoming, or Joined ↔ Hosted) the home layout's boundary is already
 * showing, so only one in this page lets the switch appear at once with a skeleton below it. Keyed by view, so
 * switching shows the skeleton instead of the other list.
 */
export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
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
