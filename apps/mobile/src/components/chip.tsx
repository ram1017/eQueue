import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

const TONES = {
  neutral: { box: "border-lime/20 bg-lime/10", text: "text-lime-soft", dot: "bg-lime-soft" },
  lime: { box: "border-transparent bg-linear-to-br from-lime to-mint", text: "text-ink", dot: "bg-ink" },
  ok: { box: "border-mint/25 bg-mint/10", text: "text-open", dot: "bg-open" },
  alert: { box: "border-alert/25 bg-alert/10", text: "text-alert", dot: "bg-alert" },
} as const;

export type ChipTone = keyof typeof TONES;

/** Small status label, e.g. "Live". `pulse` adds the breathing dot. */
export function Chip({ children, tone, pulse = false }: { children: string; tone: ChipTone; pulse?: boolean }) {
  const look = TONES[tone];
  return (
    <View className={`flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1 ${look.box}`}>
      {pulse && <PulsingDot className={look.dot} />}
      <Text className={`font-body-extrabold text-[0.7rem] leading-normal tracking-wide ${look.text}`}>{children}</Text>
    </View>
  );
}

/** The web's `animate-live`: fades and shrinks a little, 1.6 s a breath. */
function PulsingDot({ className }: { className: string }) {
  const low = useSharedValue(0);
  useEffect(() => {
    low.set(withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [low]);
  const breathe = useAnimatedStyle(() => ({ opacity: 1 - low.get() * 0.55, transform: [{ scale: 1 - low.get() * 0.2 }] }));

  return (
    <Animated.View style={breathe}>
      <View className={`size-1.5 rounded-full ${className}`} />
    </Animated.View>
  );
}
