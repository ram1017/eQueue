import { DarkTheme, ThemeProvider } from "expo-router";
import { type ReactNode, useMemo } from "react";
import { type ThemeColors, withThemeColors } from "@/features/auth/theme-colors";
import { screenTheme } from "@/lib/navigation/theme";

/** Gives every navigator inside it the app's background, taken from theme.css. */
export function NavigationTheme({ children }: { children: ReactNode }) {
  return (
    <Themed fromClassName="text-bg" toClassName="text-text">
      {children}
    </Themed>
  );
}

const Themed = withThemeColors(function Themed({ fromStyle, toStyle, children }: ThemeColors & { children: ReactNode }) {
  const background = fromStyle?.color;
  const text = toStyle?.color;
  const theme = useMemo(() => screenTheme(DarkTheme, background, text), [background, text]);
  return <ThemeProvider value={theme}>{children}</ThemeProvider>;
});
