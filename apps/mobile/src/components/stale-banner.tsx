import { Text, View } from "react-native";
import { Icon } from "@/components/icon";

const WORDS = {
  offline: "Can't reach eQueue. Showing what loaded last.",
  failed: "Could not refresh. Showing what loaded last.",
} as const;

/** Above everything, when loading again failed and what is on screen may be old. */
export function StaleBanner({ reason }: { reason: keyof typeof WORDS }) {
  return (
    <View role="status" aria-live="polite" className="flex-row items-center justify-center gap-2 border-b border-alert/25 bg-alert/15 px-4 py-2">
      <Icon name="wifi-off" size={16} className="text-alert" />
      <Text className="shrink font-body-semibold text-sm text-alert">{WORDS[reason]}</Text>
    </View>
  );
}
