import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/skeleton";
import { Tracker } from "@/features/queue/tracker";
import { api } from "@/lib/auth/session";
import { createLoader } from "@/lib/data/loader";
import { useLoader, useReloadOnFocus } from "@/lib/data/use-loader";

export default function QueueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Queue key={id} id={id} />;
}

function Queue({ id }: { id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loader] = useState(() => createLoader(async () => ({ booking: await api.getBooking(id) })));
  const { data, loadedAt, error } = useLoader(loader);
  useReloadOnFocus(loader.reload);
  const goHome = () => router.dismissTo("/");

  // The live connection keeps the numbers right from here on; loading again only renews the clock for "Starts in…".
  if (data?.booking) return <Tracker initial={data.booking} nowMs={loadedAt} onHome={goHome} />;

  return (
    <View className="flex-1 bg-bg px-4" style={{ paddingTop: insets.top + 24 }}>
      {data ? (
        <EmptyState
          icon="ticket"
          title="Queue not found"
          description="This booking does not exist, or it belongs to someone else."
          action={<Button onPress={goHome}>Back to home</Button>}
        />
      ) : error ? (
        <EmptyState
          icon="alert"
          title="Could not load this queue"
          description="Check your connection and try again."
          action={<Button onPress={() => void loader.reload()}>Try again</Button>}
        />
      ) : (
        <View aria-hidden className="gap-6">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </View>
      )}
    </View>
  );
}
