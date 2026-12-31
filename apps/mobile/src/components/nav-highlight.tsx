import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { highlightBox, isAtEdge } from "@/lib/navigation/nav-highlight";

/** Lands with a small overshoot, like the web's sliding pill; at the ends of the bar it stops dead (see isAtEdge). */
const SPRING = { damping: 17, stiffness: 190, mass: 0.9 };

/**
 * The soft shape behind the active tab. It slides to the tab you tap.
 * Runs on the UI thread (Reanimated), so it stays smooth while a screen loads. With the phone's "reduce motion"
 * setting on, Reanimated jumps to the end by itself.
 */
export function NavHighlight({ index, rowWidth }: { index: number; rowWidth: number }) {
  const { width, x } = highlightBox(index, rowWidth);
  const offset = useSharedValue(x);
  const placedFor = useRef(rowWidth);

  useEffect(() => {
    // Only a tab change slides; a new row width (rotation, split screen) just moves it into place.
    if (placedFor.current === rowWidth) offset.set(withSpring(x, { ...SPRING, overshootClamping: isAtEdge(index) }));
    else offset.set(x);
    placedFor.current = rowWidth;
  }, [index, offset, rowWidth, x]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width }, slide]}>
      <View className="flex-1 rounded-2xl bg-surface" />
    </Animated.View>
  );
}
