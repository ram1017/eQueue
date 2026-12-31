import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { Icon } from "@/components/icon";

export type JoinState = "idle" | "busy" | "done";

const LABELS: Record<JoinState, string> = { idle: "Join queue", busy: "Joining", done: "You're in" };

/** The web's lime button, which goes dark on the tap, fills with lime while joining, and ticks when you have a place. */
export function JoinButton({ state, onPress }: { state: JoinState; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      disabled={state !== "idle"}
      aria-disabled={state !== "idle"}
      aria-busy={state === "busy"}
      className="rounded-full shadow-[0_8px_30px_-8px] shadow-lime/50 active:scale-[0.97]"
    >
      <View className="min-h-12 flex-row items-center justify-center gap-2 overflow-hidden rounded-full bg-lime px-6">
        {state !== "idle" && <Fill done={state === "done"} />}
        {state === "done" && <Tick />}
        <Text aria-live="polite" className="font-body-semibold text-base text-ink">
          {LABELS[state]}
        </Text>
      </View>
    </Pressable>
  );
}

/** Nearly full in 0.9 s, then creeps until the answer comes. */
function Fill({ done }: { done: boolean }) {
  const filled = useSharedValue(0);
  useEffect(() => {
    filled.set(
      done
        ? withTiming(1, { duration: 250 })
        : withSequence(withTiming(0.85, { duration: 900, easing: Easing.bezier(0.3, 0.1, 0.3, 1) }), withTiming(0.97, { duration: 8000 })),
    );
  }, [done, filled]);
  const style = useAnimatedStyle(() => ({ width: `${filled.get() * 100}%` }));

  return (
    <>
      <View className="absolute inset-0 bg-ink/30" />
      <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0 }, style]}>
        <View className="flex-1 bg-lime" />
      </Animated.View>
    </>
  );
}

/** A check that is uncovered from left to right, so it looks drawn. */
function Tick() {
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.set(withDelay(150, withTiming(1, { duration: 350, easing: Easing.out(Easing.ease) })));
  }, [drawn]);
  const style = useAnimatedStyle(() => ({ width: drawn.get() * 20 }));

  return (
    <View className="size-5">
      <Animated.View style={[{ height: 20, overflow: "hidden" }, style]}>
        <Icon name="check" size={20} className="text-ink" />
      </Animated.View>
    </View>
  );
}
