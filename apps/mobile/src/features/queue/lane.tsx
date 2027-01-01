import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { DOT_STEP, laneAfter, laneSlots, startLane } from "./stage";

const STEP = { duration: 340, easing: Easing.bezier(0.4, 0, 0.2, 1) };

/** The line in front of you: one dot each, then "+N", then you. When the front one goes, it pops out and everyone moves up. */
export function Lane({ ahead, screenWidth }: { ahead: number; screenWidth: number }) {
  const slots = laneSlots(screenWidth);
  const [lane, setLane] = useState(() => startLane(ahead));
  // Settled while drawing, so the dots never show the new count in their old places.
  if (lane.ahead !== ahead) setLane(laneAfter(lane, ahead));

  const shown = Math.min(lane.ahead, slots);
  const going = Math.min(lane.leaving, slots);
  const width = useSharedValue(shown * DOT_STEP);
  useEffect(() => {
    width.set(withTiming(shown * DOT_STEP, STEP));
  }, [shown, width]);
  const row = useAnimatedStyle(() => ({ width: width.get() }));

  return (
    <View role="img" aria-label={`You are number ${ahead + 1} in line`} className="h-10 flex-row items-center">
      <Animated.View style={[{ height: 40 }, row]}>
        {Array.from({ length: going + shown }, (_, index) => {
          const place = index - going;
          // Numbered from when the screen opened, so a dot stays the same dot as it moves up.
          return <Dot key={lane.front + place} place={place} />;
        })}
      </Animated.View>
      {lane.ahead > shown && <Text className="mr-2 ml-0.5 font-body-bold text-sm text-muted">+{lane.ahead - shown}</Text>}
      <View className="rounded-full bg-lime px-4 py-2">
        <Text className="font-body-extrabold text-sm text-ink">You</Text>
      </View>
    </View>
  );
}

/** `place` 0 is the front; below 0 they have just gone. */
function Dot({ place }: { place: number }) {
  const gone = place < 0;
  const x = useSharedValue((place + 1) * DOT_STEP);
  const here = useSharedValue(0);
  useEffect(() => {
    // The one who goes rises out of the line where they stood.
    if (!gone) x.set(withTiming(place * DOT_STEP, STEP));
    here.set(withTiming(gone ? 0 : 1, STEP));
  }, [gone, here, place, x]);
  const style = useAnimatedStyle(() => ({
    opacity: here.get(),
    transform: [{ translateX: x.get() }, { translateY: gone ? (1 - here.get()) * -26 : 0 }, { scale: 0.4 + here.get() * 0.6 }],
  }));

  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 6 }, style]}>
      <View className={`size-7 items-center justify-center rounded-full ${place <= 0 ? "bg-text" : "bg-white/10"}`}>
        <Text className={`font-body-extrabold text-[0.8rem] leading-normal ${place <= 0 ? "text-ink" : "text-text"}`}>{Math.max(1, place + 1)}</Text>
      </View>
    </Animated.View>
  );
}
