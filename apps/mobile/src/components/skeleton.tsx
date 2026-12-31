import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

/** Placeholder block with the web's soft shimmer. Size and round it with `className`. */
export function Skeleton({ className }: { className: string }) {
  const [width, setWidth] = useState(0);
  const passed = useSharedValue(0);
  useEffect(() => {
    passed.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.linear }), -1));
  }, [passed]);
  // The light is two boxes wide and repeats, so sliding it by exactly that much loops without a jump.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: (passed.get() - 1) * width * 2 }] }));

  return (
    <View aria-hidden className={`overflow-hidden bg-surface ${className}`} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: width * 4, flexDirection: "row" }, slide]}>
        <View className="flex-1 bg-linear-to-r from-surface via-panel to-surface" />
        <View className="flex-1 bg-linear-to-r from-surface via-panel to-surface" />
      </Animated.View>
    </View>
  );
}
