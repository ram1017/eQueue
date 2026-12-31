import { useFocusEffect } from "expo-router";
import { type ReactNode, useCallback } from "react";
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { phase } from "@/lib/motion/phase";

// The event page's own motion (docs: "Mobile looks like the web, with two differences").
const TOTAL_MS = 700;
const GLIDE = Easing.bezierFn(0.2, 0.8, 0.2, 1);
const SHEET = Easing.bezierFn(0.2, 0.9, 0.25, 1);

/**
 * One clock for everything that moves in, in ms: it runs each time the page is opened. The page stays loaded when you
 * leave it, so the clock goes back to 0 out of sight, ready for the next visit.
 */
export function useEntrance(): SharedValue<number> {
  const clock = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      clock.set(withTiming(TOTAL_MS, { duration: TOTAL_MS, easing: Easing.linear }));
      return () => clock.set(withDelay(350, withTiming(0, { duration: 0 })));
    }, [clock]),
  );
  return clock;
}

type EntranceProps = { clock: SharedValue<number>; children: ReactNode };

/** The page slides in from the right. */
export function PushIn({ clock, children }: EntranceProps) {
  const style = useAnimatedStyle(() => {
    const shown = GLIDE(phase(clock.get(), 0, 380));
    return { opacity: shown, transform: [{ translateX: (1 - shown) * 56 }] };
  });
  return <Animated.View style={[{ gap: 24 }, style]}>{children}</Animated.View>;
}

/** The two numbers rise one after the other. */
export function RiseIn({ clock, index, children }: EntranceProps & { index: number }) {
  const style = useAnimatedStyle(() => {
    const shown = GLIDE(phase(clock.get(), index * 70, 550));
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 28 }] };
  });
  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}

/** The join card comes up from below, by its own height. */
export function SheetIn({ clock, children }: EntranceProps) {
  const style = useAnimatedStyle(() => {
    const shown = SHEET(phase(clock.get(), 0, 420));
    return { opacity: Math.min(1, shown * 3), transform: [{ translateY: `${(1 - shown) * 100}%` }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}
