import type { BookingSummary } from "@equeue/contracts";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { PlaceholderScreen } from "@/components/placeholder-screen";
import { api } from "@/lib/auth/session";
import { createLoader } from "@/lib/data/loader";
import { useLoader, useReloadOnFocus } from "@/lib/data/use-loader";
import { useLiveBooking } from "@/lib/live/use-live-booking";

/** Plain live numbers, to try the live connection on a phone. The real tracker replaces this whole file. */
export default function QueueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Queue key={id} id={id} />;
}

function Queue({ id }: { id: string }) {
  const [loader] = useState(() => createLoader(() => api.getBooking(id)));
  const { data, error } = useLoader(loader);
  useReloadOnFocus(loader.reload);
  return (
    <PlaceholderScreen back title={data?.event.name ?? "Your place"} note="The live tracker is not built yet. These numbers are live.">
      {data ? <LiveNumbers initial={data} /> : error && <Text className="mt-6 font-body text-base text-alert">Could not load this. Go back and try again.</Text>}
    </PlaceholderScreen>
  );
}

function LiveNumbers({ initial }: { initial: BookingSummary }) {
  const { booking, connected } = useLiveBooking(initial);
  return (
    <View className="mt-6 gap-1" aria-live="polite">
      <Text className="font-body-semibold text-base text-text">Status: {booking.status.replace("_", " ")}</Text>
      {booking.ahead !== null && <Text className="font-body text-base text-text">People ahead: {booking.ahead}</Text>}
      {booking.etaMinutes !== null && <Text className="font-body text-base text-text">Wait: about {booking.etaMinutes} min</Text>}
      {!connected && <Text className="font-body text-base text-alert">Reconnecting…</Text>}
    </View>
  );
}
