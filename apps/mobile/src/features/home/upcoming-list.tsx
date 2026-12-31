import { useRouter } from "expo-router";
import { View } from "react-native";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FadeUp } from "@/components/fade-up";
import { SectionLabel } from "@/components/section-label";
import { Skeleton } from "@/components/skeleton";
import { useLoader } from "@/lib/data/use-loader";
import { useHome } from "./home-context";
import { Ticket } from "./ticket";
import { upcomingGroups } from "./view-models";

/** Every queue you have joined and not finished, by day: live ones move, queued ones wait for the host. */
export function UpcomingList() {
  const router = useRouter();
  const { upcoming } = useHome();
  const { data, loadedAt, error } = useLoader(upcoming);

  if (!data) {
    if (!error) return <TicketListSkeleton />;
    return (
      <EmptyState
        icon="alert"
        title="Could not load this"
        description="Check your connection and try again."
        action={<Button onPress={() => void upcoming.reload()}>Try again</Button>}
      />
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState icon="ticket" title="No queues yet" description="Enter an event code above to join one. It will show up here." />
    );
  }
  return (
    <View className="gap-8">
      {upcomingGroups(data, loadedAt).map((group) => (
        <View key={group.key}>
          <SectionLabel>{group.label}</SectionLabel>
          <View className="mt-3 gap-3">
            {group.tickets.map((ticket, index) => (
              <FadeUp key={ticket.id} index={index}>
                <Ticket ticket={ticket} onPress={() => router.push({ pathname: "/queue/[id]", params: { id: ticket.id } })} />
              </FadeUp>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function TicketListSkeleton() {
  return (
    <View aria-hidden className="gap-3">
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-24 rounded-2xl" />
      ))}
    </View>
  );
}
