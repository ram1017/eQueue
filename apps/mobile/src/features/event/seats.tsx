import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

/**
 * One bar for each person the group may have; the ones in your group are lit. Only a picture of the number above it.
 * It lies in the gap under the stepper and takes no room, so everything stays where the web has it.
 */
export function Seats({ taken, total }: { taken: number; total: number }) {
  return (
    <View aria-hidden pointerEvents="none" className="absolute inset-x-4 -bottom-2.5 flex-row gap-1.5">
      {Array.from({ length: total }, (_, index) => (
        <Seat key={index} lit={index < taken} />
      ))}
    </View>
  );
}

function Seat({ lit }: { lit: boolean }) {
  const light = useSharedValue(lit ? 1 : 0);
  useEffect(() => {
    light.set(withTiming(lit ? 1 : 0, { duration: 250, easing: Easing.out(Easing.ease) }));
  }, [light, lit]);
  const style = useAnimatedStyle(() => ({ flex: 1, opacity: light.get(), transform: [{ scaleX: 0.4 + light.get() * 0.6 }] }));

  return (
    <View className="h-1 flex-1 rounded-full bg-surface">
      <Animated.View style={style}>
        <View className="flex-1 rounded-full bg-lime" />
      </Animated.View>
    </View>
  );
}
