import type { ReactNode } from "react";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/icon";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type PlaceholderScreenProps = { title: string; note: string; /** For screens opened on top of the tabs. */ back?: boolean; children?: ReactNode };

/** Stands in for a screen until the real one is built. */
export function PlaceholderScreen({ title, note, back = false, children }: PlaceholderScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-bg px-4" style={{ paddingTop: insets.top + 24 }}>
      {back && (
        <Pressable role="button" onPress={() => router.back()} className="-ml-2 mb-4 min-h-11 flex-row items-center gap-1 self-start px-2 active:opacity-70">
          <Icon name="chevron-left" size={18} className="text-muted" />
          <Text className="font-body text-sm text-muted">Back</Text>
        </Pressable>
      )}
      <Text accessibilityRole="header" className="font-display text-3xl tracking-tight text-text">
        {title}
      </Text>
      <Text className="mt-1 font-body text-base text-muted">{note}</Text>
      {children}
    </View>
  );
}
