import { EmptyState } from "@/components/empty-state";
import { HomeShell } from "@/features/home/home-shell";

export default function SearchScreen() {
  return (
    <HomeShell tab={1}>
      <EmptyState icon="search" title="Search is not built yet" description="Until then, join with the event code above." />
    </HomeShell>
  );
}
