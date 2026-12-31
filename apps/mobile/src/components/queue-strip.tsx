import { useState } from "react";
import { View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";

/** Dots sit 32px apart and move eight places while the strip scrolls into view, like the web's. */
const SLOT = 32;
const TRAVEL = SLOT * 8;

/**
 * Decorative: a line of dots gliding towards a lime ring as you scroll to the end of the page. Each one warms to lime
 * as it nears the ring, which lights up when the last one arrives. `arrived` runs from 0 to 1.
 */
export function QueueStrip({ arrived }: { arrived: SharedValue<number> }) {
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const ping = useAnimatedStyle(() => {
    const p = still ? 0 : arrived.get();
    return { opacity: interpolate(p, [0.8, 1], [0, 0.7], "clamp"), transform: [{ scale: interpolate(p, [0.8, 1], [1, 2.2], "clamp") }] };
  });

  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" className="h-10 flex-row items-center gap-2">
      <View className="size-4 items-center justify-center">
        <Animated.View style={[{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }, ping]}>
          <View className="flex-1 rounded-full border border-lime" />
        </Animated.View>
        <View className="absolute inset-0 rounded-full border border-lime/70" />
        <View className="size-1.5 rounded-full bg-lime" />
      </View>
      <View className="h-3 flex-1 overflow-hidden" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 &&
          Array.from({ length: Math.ceil(width / SLOT) + 1 }, (_, i) => <Dot key={i} index={i} width={width} arrived={arrived} still={still} />)}
      </View>
    </View>
  );
}

type DotProps = { index: number; width: number; arrived: SharedValue<number>; still: boolean };

/** Every slot looks the same, so a dot only ever moves within its own slot and then starts again. */
function Dot({ index, width, arrived, still }: DotProps) {
  const place = useAnimatedStyle(() => {
    const x = SLOT / 2 + index * SLOT - ((still ? 0 : arrived.get() * TRAVEL) % SLOT);
    return {
      opacity: interpolate(x, [0, width * 0.08, width * 0.7, width], [0, 1, 1, 0], "clamp"),
      transform: [{ translateX: x - 3 }],
    };
  });
  const warmth = useAnimatedStyle(() => {
    const x = SLOT / 2 + index * SLOT - ((still ? 0 : arrived.get() * TRAVEL) % SLOT);
    return { opacity: interpolate(x, [0, width * 0.28], [1, 0], "clamp") };
  });

  return (
    <Animated.View style={[{ position: "absolute", top: 3 }, place]}>
      <View className="size-1.5 rounded-full bg-white/[0.22]" />
      <Animated.View style={[{ position: "absolute", top: 0, left: 0 }, warmth]}>
        <View className="size-1.5 rounded-full bg-lime" />
      </Animated.View>
    </Animated.View>
  );
}
