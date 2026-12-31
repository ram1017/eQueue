import { EmptyState } from "@/components/empty-state";
import { HomeShell } from "@/features/home/home-shell";

export default function ActivityScreen() {
  return (
    <HomeShell tab={2}>
      <EmptyState icon="clock" title="Activity is not built yet" description="Queues you joined and events you host will show here." />
    </HomeShell>
  );
}
