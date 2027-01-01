import { type ReactNode, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { Icon } from "@/components/icon";

const ROLL = { duration: 420, easing: Easing.bezier(0.3, 1.5, 0.6, 1) };

type StepperProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Read out with the − and + buttons, e.g. "people". */
  unit: string;
  disabled?: boolean;
};

/** The web's − number +, for small whole numbers. The number can also be typed, and rolls in when a button changes it. */
export function Stepper({ label, value, min, max, onChange, unit, disabled = false }: StepperProps) {
  /** What is being typed; `value` is always a number inside the limits. */
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const rolled = useSharedValue(1);
  const roll = useAnimatedStyle(() => ({ opacity: Math.min(1, rolled.get()), transform: [{ translateY: (1 - rolled.get()) * 17 }] }));

  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  function step(by: number) {
    setDraft(null);
    onChange(clamp(value + by));
    rolled.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, ROLL)));
  }
  function type(text: string) {
    const digits = text.replace(/\D/g, "");
    // Never shows more than `max`: tapping a button does not leave the field first, so what shows must be what is sent.
    setDraft(digits === "" ? "" : String(Math.min(max, Number(digits))));
    onChange(clamp(digits === "" ? min : Number(digits)));
  }

  return (
    // The ring only changes colour: see text-field.tsx.
    <View
      className={`min-h-14 flex-row items-center justify-between gap-2 rounded-2xl border bg-black/40 px-1.5 shadow-[0_0_0_4px] ${focused ? "border-lime shadow-lime/15" : "border-line shadow-transparent"}`}
    >
      <StepButton label={`Fewer ${unit}`} disabled={disabled || value <= min} onPress={() => step(-1)}>
        <View className="h-0.5 w-3.5 rounded-full bg-text" />
      </StepButton>
      <Animated.View style={[{ flex: 1 }, roll]}>
        <TextInput
          aria-label={label}
          value={draft ?? String(value)}
          onChangeText={type}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setDraft(null);
          }}
          editable={!disabled}
          inputMode="numeric"
          maxLength={Math.max(3, String(max).length)}
          selectTextOnFocus
          className="py-0 text-center font-display text-xl text-text"
        />
      </Animated.View>
      <StepButton label={`More ${unit}`} disabled={disabled || value >= max} onPress={() => step(1)}>
        <Icon name="plus" size={16} />
      </StepButton>
    </View>
  );
}

function StepButton({ label, disabled, onPress, children }: { label: string; disabled: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      aria-disabled={disabled}
      onPress={onPress}
      className={`size-11 items-center justify-center rounded-xl active:bg-white/[0.06] ${disabled ? "opacity-30" : "opacity-100"}`}
    >
      {children}
    </Pressable>
  );
}
