import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Stands in for a tab until its real screen is built. */
export function PlaceholderScreen({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-bg px-4" style={{ paddingTop: insets.top + 24 }}>
      <Text accessibilityRole="header" className="font-display text-3xl tracking-tight text-text">
        {title}
      </Text>
      <Text className="mt-1 font-body text-base text-muted">{note}</Text>
      {children}
    </View>
  );
}
