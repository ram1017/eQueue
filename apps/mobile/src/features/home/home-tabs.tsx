import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle } from "react-native-reanimated";
import { useHome } from "./home-context";
import { HOME_TABS } from "./pill-motion";

/** The row's own padding (p-1) and the space between tabs (gap-1). */
const PAD = 4;
const GAP = 4;

/** Upcoming / Search / Activity, with one lime pill that slides between them. `active` is the screen it is drawn on. */
export function HomeTabs({ active }: { active: number }) {
  const router = useRouter();
  const { pill } = useHome();
  const [rowWidth, setRowWidth] = useState(0);
  const tabWidth = (rowWidth - PAD * 2 - GAP * (HOME_TABS.length - 1)) / HOME_TABS.length;

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: PAD + pill.position.get() * (tabWidth + GAP) }] }));
  const squash = useAnimatedStyle(() => ({
    transformOrigin: `${pill.origin.get()} center`,
    transform: [{ scaleX: pill.scaleX.get() }, { scaleY: pill.scaleY.get() }],
  }));

  return (
    <View className="py-1">
      <View className="rounded-full border border-line bg-white/[0.03]">
        <View role="tablist" aria-label="Home sections" className="flex-row gap-1 p-1" onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
          {rowWidth > 0 && (
            <Animated.View pointerEvents="none" style={[{ position: "absolute", top: PAD, bottom: PAD, left: 0, width: tabWidth }, slide]}>
              <Animated.View style={[{ flex: 1 }, squash]}>
                <View className="flex-1 rounded-full bg-lime shadow-[0_4px_14px_-4px] shadow-lime/40" />
              </Animated.View>
            </Animated.View>
          )}
          {HOME_TABS.map((tab, index) => (
            <Pressable
              key={tab.href}
              role="tab"
              aria-label={tab.label}
              aria-selected={index === active}
              onPress={() => {
                pill.moveTo(index);
                router.navigate(tab.href);
              }}
              className="min-h-11 flex-1 items-center justify-center"
            >
              <TabLabel index={index}>{tab.label}</TabLabel>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

/** Grey text with the dark one on top, which shows as the pill comes under it. */
function TabLabel({ index, children }: { index: number; children: string }) {
  const { pill } = useHome();
  const dark = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(pill.position.get() - index), [0, 0.6], [1, 0], "clamp") }));
  const light = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(pill.position.get() - index), [0, 0.6], [0, 1], "clamp") }));
  return (
    <View>
      <Animated.View style={light}>
        <Text className="font-body-bold text-sm text-muted">{children}</Text>
      </Animated.View>
      <Animated.View aria-hidden style={[{ position: "absolute", top: 0, left: 0 }, dark]}>
        <Text numberOfLines={1} className="font-body-bold text-sm text-ink">
          {children}
        </Text>
      </Animated.View>
    </View>
  );
}
