import type { Metadata } from "next";
import { ActivitySwitch } from "@/features/activity/activity-switch";
import { HostedList } from "@/features/activity/hosted-list";
import { JoinedList } from "@/features/activity/joined-list";
import { parseActivityView } from "@/features/activity/views";

export const metadata: Metadata = { title: "Activity" };

/** Activity: what you have joined and what you host, behind a Joined / Hosted switch. */
export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const view = parseActivityView((await searchParams).view);

  return (
    <div className="space-y-6">
      <ActivitySwitch active={view} />
      {view === "hosted" ? <HostedList /> : <JoinedList />}
    </div>
  );
}
