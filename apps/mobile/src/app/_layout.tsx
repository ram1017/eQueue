import "../global.css";
import { DMMono_500Medium } from "@expo-google-fonts/dm-mono/500Medium";
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

SplashScreen.preventAutoHideAsync();

/** Root of the app: loads the fonts behind the splash screen, then shows the tabs. Dark only, like the web. */
export default function RootLayout() {
  const [loaded, error] = useFonts({ Manrope_500Medium, Manrope_700Bold, SpaceGrotesk_600SemiBold, DMMono_500Medium });
  // A font that fails to load must not leave the person on the splash screen: the system font takes over.
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
