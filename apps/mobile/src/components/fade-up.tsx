import { type ReactNode, useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

const ENTER = { duration: 500, easing: Easing.bezier(0.2, 0.8, 0.2, 1) };

type FadeUpProps = {
  children: ReactNode;
  /** Wait before it starts, in ms. */
  delay?: number;
  /** For lists: the nth item follows the one before it (capped, so a long list does not feel slow). */
  index?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * The web's `fade-up` entrance: rises 12px while fading in, once, when it first shows.
 * Not Reanimated's `entering`: in a browser that takes the finished item out of the layout.
 */
export function FadeUp({ children, delay = 0, index = 0, style }: FadeUpProps) {
  const shown = useSharedValue(0);
  const wait = delay + Math.min(index, 8) * 60;
  useEffect(() => {
    shown.set(withDelay(wait, withTiming(1, ENTER)));
  }, [shown, wait]);
  const rise = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 12 }] }));

  return <Animated.View style={[style, rise]}>{children}</Animated.View>;
}
