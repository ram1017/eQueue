import { useState } from "react";
import { TextInput, type TextInputProps, View } from "react-native";

type TextFieldProps = Omit<TextInputProps, "className" | "style"> & {
  label: string;
  invalid?: boolean;
  /** Ready for typing from the start: the ring shows before the first tap, without opening the keyboard. */
  inviting?: boolean;
  /** The placeholder one size smaller than what is typed (the web's `placeholder:text-base`). */
  smallPlaceholder?: boolean;
};

/** One bordered input: lime with a soft ring while typing, red when what was typed is wrong. */
export function TextField({ label, invalid = false, inviting = false, smallPlaceholder = false, onFocus, onBlur, ...input }: TextFieldProps) {
  const [lit, setLit] = useState(inviting);
  // The ring's shadow is always there and only changes colour: adding it on focus would make NativeWind rebuild the
  // input, which closes the keyboard.
  const look = lit ? "border-lime shadow-lime/15" : invalid ? "border-alert/70 shadow-transparent" : "border-line shadow-transparent";

  // React Native has one size for both, so the size changes with the first letter.
  const size = smallPlaceholder && !input.value ? "text-base" : "text-lg";

  return (
    <View className={`rounded-2xl border bg-bg/60 shadow-[0_0_0_4px] ${look}`}>
      <TextInput
        {...input}
        aria-label={label}
        onFocus={(event) => {
          setLit(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setLit(false);
          onBlur?.(event);
        }}
        className={`min-h-[3.375rem] px-4 font-body ${size} text-text placeholder:text-muted/50`}
      />
    </View>
  );
}
