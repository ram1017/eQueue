import { useRouter } from "expo-router";
import { Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/icon";

/** Lime "+" above the bottom bar on every tab: create an event from anywhere. */
export function CreateFab() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      role="button"
      aria-label="Create event"
      onPress={() => router.push("/events/new")}
      style={{ bottom: 100 + insets.bottom }}
      className="absolute right-4 size-14 items-center justify-center rounded-2xl bg-lime shadow-[0_10px_30px_-8px] shadow-lime/60 active:scale-95"
    >
      <Icon name="plus" size={28} className="text-ink" />
    </Pressable>
  );
}
