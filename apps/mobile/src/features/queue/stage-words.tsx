import type { BookingSummary } from "@equeue/contracts";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { calledSize, numeralSize, numeralTracking } from "./stage";
import { stageWords, type WaitingState } from "./view-model";

type Place = { /** Room for the buttons at the top. */ top: number; width: number; onLime: boolean };

/** 0 to 1 each time the number changes: it rolls in from below. Shared, so both copies of the words roll as one. */
export function useRoll(numeral: string): SharedValue<number> {
  const rolled = useSharedValue(1);
  useEffect(() => {
    rolled.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 420, easing: Easing.bezier(0.3, 1.5, 0.6, 1) })));
  }, [numeral, rolled]);
  return rolled;
}

/** While you wait: whose queue, the big number, the wait. */
export function WaitingWords({ event, state, stage, rolled, top, width, onLime, onNameHeight }: Place & { event: BookingSummary["event"]; state: WaitingState; /** Height above the panel. */ stage: number; rolled: SharedValue<number>; onNameHeight: (height: number) => void }) {
  const { numeral, caption, foot } = stageWords(state);
  const size = numeralSize(numeral, width, stage - top - 190);
  const roll = useAnimatedStyle(() => ({ opacity: Math.min(1, rolled.get()), transform: [{ translateY: (1 - rolled.get()) * size * 0.48 }] }));
  const strong = onLime ? "text-ink" : "text-text";

  return (
    <View className="px-6 pb-6" style={{ height: stage, paddingTop: top }}>
      <View onLayout={({ nativeEvent }) => onNameHeight(nativeEvent.layout.height)}>
        <Text numberOfLines={2} className={`font-body-extrabold text-xl leading-tight ${strong}`}>
          {event.name}
        </Text>
        <Text numberOfLines={1} className={`font-body text-[0.95rem] ${onLime ? "text-ink/70" : "text-muted"}`}>
          {event.venue}
        </Text>
      </View>
      <View className="flex-1 justify-center">
        <Animated.View style={roll}>
          {/* A full line height, taken back by the margins: Android cuts off what sticks out of a shorter line. */}
          <Text
            numberOfLines={1}
            className={`font-display-medium ${onLime ? "text-ink" : "text-lime"}`}
            style={{ fontSize: size, lineHeight: size, letterSpacing: size * numeralTracking(numeral), marginVertical: size * -0.1, paddingRight: size * 0.07 }}
          >
            {numeral}
          </Text>
        </Animated.View>
        <Text className={`mt-4 font-body-extrabold text-xl ${strong}`}>{caption}</Text>
      </View>
      <View className="flex-row flex-wrap justify-between gap-x-4">
        {foot.map((line) => (
          <Text key={line} className={`font-body-extrabold text-lg ${strong}`}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Your turn. The big words take the room that the event's name, the directions and the pass leave them. */
export function CalledWords({ event, top, width, bottom, onLime }: Place & { event: BookingSummary["event"]; /** Where the pass starts. */ bottom: number }) {
  const [nameHeight, setNameHeight] = useState(25);
  const [directionsHeight, setDirectionsHeight] = useState(55);
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: 550, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }));
  }, [shown]);
  const rise = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * 28 }] }));
  const size = calledSize(width, bottom - top - nameHeight - directionsHeight - 56);
  const line = { fontSize: size, lineHeight: size, letterSpacing: size * -0.07, paddingRight: size * 0.07 };
  const color = onLime ? "text-ink" : "text-text";

  return (
    <Animated.View style={[{ paddingTop: top, paddingHorizontal: 24 }, rise]}>
      <Text onLayout={({ nativeEvent }) => setNameHeight(nativeEvent.layout.height)} numberOfLines={2} className={`font-body-extrabold text-xl leading-tight ${color}`}>
        {event.name}
      </Text>
      <View className="mt-5" role="heading" aria-label="You're up">
        <Text className={`font-display ${color}`} style={line}>
          {"You're"}
        </Text>
        <Text className={`font-display ${color}`} style={[line, { marginTop: size * -0.12 }]}>
          up
        </Text>
      </View>
      <Text onLayout={({ nativeEvent }) => setDirectionsHeight(nativeEvent.layout.height)} className={`mt-5 font-body-bold text-xl leading-snug ${color}`}>
        Head to {event.venue} and show this pass.
      </Text>
    </Animated.View>
  );
}
