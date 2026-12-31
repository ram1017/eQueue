import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

/** The web button's spinning ring. `className` gives the ring's colour, e.g. `border-ink`. */
export function Spinner({ className }: { className: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1));
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  return (
    <Animated.View style={spin}>
      <View className={`size-4 rounded-full border-2 ${className} border-t-transparent`} />
    </Animated.View>
  );
}
