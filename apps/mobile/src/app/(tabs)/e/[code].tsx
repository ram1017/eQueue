import type { EventPage } from "@equeue/contracts";
import { isEventCode, normalizeEventCode } from "@equeue/domain";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { AppPage } from "@/components/app-page";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PushIn, useEntrance } from "@/features/event/entrance";
import { EventDetails, EventSkeleton } from "@/features/event/event-page";
import { useHome } from "@/features/home/home-context";
import { api } from "@/lib/auth/session";
import { createLoader } from "@/lib/data/loader";
import { useLoader, useReloadOnFocus } from "@/lib/data/use-loader";

export default function EventScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const eventCode = normalizeEventCode(code ?? "");
  // The tabs keep this screen, so another event needs a fresh start.
  return <Event key={eventCode} code={eventCode} />;
}

function Event({ code }: { code: string }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { eventGlass, upcoming } = useHome();
  const [loader] = useState(() => createLoader(async () => ({ event: isEventCode(code) ? await api.getEventPage(code) : null })));
  const { data, loadedAt, error } = useLoader(loader);
  useReloadOnFocus(loader.reload);
  const clock = useEntrance();

  const change = useCallback(
    (part: Partial<EventPage>) => {
      const event = loader.get().data?.event;
      if (event) loader.put({ event: { ...event, ...part } });
    },
    [loader],
  );
  const openPlace = useCallback(
    (bookingId: string) => {
      change({ myBookingId: bookingId });
      void upcoming.reload();
      // Not if they went somewhere else while it was joining: the place is theirs either way.
      if (navigation.isFocused()) router.push({ pathname: "/queue/[id]", params: { id: bookingId } });
    },
    [change, navigation, router, upcoming],
  );

  return (
    <AppPage glass={eventGlass} stale={data && error} onRefresh={loader.reload}>
      <PushIn clock={clock}>
        {data?.event && (
          <EventDetails event={data.event} nowMs={loadedAt} clock={clock} onJoined={openPlace} onNotify={(notify) => change({ notify })} />
        )}
        {data && !data.event && (
          <EmptyState
            icon="ticket"
            title="Event not found"
            description="No event has this code. Check it and try again."
            action={<Button onPress={() => router.navigate("/")}>Back to home</Button>}
          />
        )}
        {!data && !error && <EventSkeleton />}
        {!data && error && (
          <EmptyState
            icon="alert"
            title="Could not load this"
            description="Check your connection and try again."
            action={<Button onPress={() => void loader.reload()}>Try again</Button>}
          />
        )}
      </PushIn>
    </AppPage>
  );
}
