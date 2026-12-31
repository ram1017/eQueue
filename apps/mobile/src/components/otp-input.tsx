import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { OTP_LENGTH } from "@equeue/domain";

type OtpInputProps = { label: string; value: string; onChange: (value: string) => void; invalid: boolean; editable: boolean };

/**
 * One real input, so pasting, code autofill and screen readers work, drawn as six boxes. The input lies on top with
 * see-through text: at opacity 0, iOS would not let it be tapped.
 */
export function OtpInput({ label, value, onChange, invalid, editable }: OtpInputProps) {
  const [focused, setFocused] = useState(false);
  const shift = useSharedValue(0);

  useEffect(() => {
    if (!invalid) return;
    const step = (to: number) => withTiming(to, { duration: 100, easing: Easing.inOut(Easing.ease) });
    shift.set(withSequence(step(-6), step(6), step(-6), step(0)));
  }, [invalid, shift]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));

  return (
    <Animated.View style={shake}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" className="flex-row gap-2">
        {Array.from({ length: OTP_LENGTH }, (_, i) => {
          const char = value[i];
          const active = focused && i === value.length;
          const look = invalid
            ? "border-alert/70 shadow-transparent"
            : active
              ? "border-lime shadow-lime/15"
              : char
                ? "border-lime/50 shadow-transparent"
                : "border-line shadow-transparent";
          return (
            <View key={i} className={`aspect-[4/5] flex-1 items-center justify-center rounded-2xl border bg-forest shadow-[0_0_0_4px] ${look}`}>
              {char ? <Text className="font-display text-2xl text-lime">{char}</Text> : active && <Caret />}
            </View>
          );
        })}
      </View>
      <TextInput
        aria-label={label}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, OTP_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={editable}
        autoFocus
        caretHidden
        keyboardType="number-pad"
        autoComplete="one-time-code"
        className="absolute inset-0 text-transparent"
      />
    </Animated.View>
  );
}

function Caret() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(0, { duration: 1000, easing: Easing.steps(2, false) }), -1));
  }, [opacity]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View style={blink}>
      <View className="h-7 w-0.5 bg-lime" />
    </Animated.View>
  );
}
