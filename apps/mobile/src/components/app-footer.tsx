import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/components/logo";
import { QueueStrip } from "@/components/queue-strip";

const LINKS = [
  { label: "About", page: "about" },
  { label: "Help", page: "help" },
  { label: "Privacy", page: "privacy" },
  { label: "Terms", page: "terms" },
] as const;

/** The web's footer: the moving queue, brand line, a few links. The room below keeps it clear of the bottom bar. */
export function AppFooter({ arrived }: { arrived: SharedValue<number> }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View className="px-4" style={{ paddingBottom: 176 + insets.bottom }}>
      <QueueStrip arrived={arrived} />
      <View className="mt-4 gap-5 border-t border-line pt-6">
        <View className="gap-2">
          <Logo size="sm" />
          <Text className="font-body text-sm text-muted">Skip the line, not the moment.</Text>
        </View>
        <View className="flex-row flex-wrap gap-x-1">
          {LINKS.map(({ label, page }) => (
            <Pressable
              key={page}
              role="link"
              onPress={() => router.push({ pathname: "/info/[page]", params: { page } })}
              className="min-h-11 justify-center px-2 active:opacity-70"
            >
              <Text className="font-body text-sm text-muted">{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text className="mt-4 font-body text-xs text-muted/70">© 2026 eQueue</Text>
    </View>
  );
}
