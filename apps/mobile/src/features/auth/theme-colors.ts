import { styled } from "nativewind";
import type { ComponentType } from "react";
import type { ColorValue } from "react-native";

/** The two ends of a gradient, as NativeWind hands them over. */
export type ThemeColors = { fromStyle?: { color?: ColorValue }; toStyle?: { color?: ColorValue } };

/**
 * Lets an SVG drawing take its two colours as text classes, so they come from theme.css:
 * `fromClassName="text-lime" toClassName="text-mint"`. SVG gradients cannot read classes themselves.
 */
export function withThemeColors<P extends ThemeColors>(Drawing: ComponentType<P>) {
  return styled(Drawing as ComponentType<ThemeColors>, { fromClassName: "fromStyle", toClassName: "toStyle" }) as ComponentType<
    Omit<P, keyof ThemeColors> & { fromClassName: string; toClassName: string }
  >;
}
