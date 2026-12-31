import type { ColorValue } from "react-native";

type Theme = { colors: { background: ColorValue; card: ColorValue; text: ColorValue } };

/**
 * The navigation library paints its own background behind every screen, near-white by default. It shows for a moment
 * when a tab appears before its content is drawn: a white flash. This makes it the app's own background.
 */
export function screenTheme<T extends Theme>(base: T, background: ColorValue | undefined, text: ColorValue | undefined): T {
  const { colors } = base;
  return {
    ...base,
    colors: { ...colors, background: background ?? colors.background, card: background ?? colors.card, text: text ?? colors.text },
  };
}
