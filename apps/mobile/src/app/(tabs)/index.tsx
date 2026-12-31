import { HomeShell } from "@/features/home/home-shell";
import { useHome } from "@/features/home/home-context";
import { UpcomingList } from "@/features/home/upcoming-list";
import { useLoader } from "@/lib/data/use-loader";

export default function HomeScreen() {
  const { upcoming } = useHome();
  const { data, error } = useLoader(upcoming);
  return (
    <HomeShell tab={0} reload={upcoming.reload} stale={data ? error : null}>
      <UpcomingList />
    </HomeShell>
  );
}
