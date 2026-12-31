import "../global.css";
import { DMMono_400Regular } from "@expo-google-fonts/dm-mono/400Regular";
import { Manrope_400Regular } from "@expo-google-fonts/manrope/400Regular";
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { SpaceGrotesk_500Medium } from "@expo-google-fonts/space-grotesk/500Medium";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { NavigationTheme } from "@/components/navigation-theme";
import { stageOf } from "@/lib/auth/session-store";
import { startSession, useSession } from "@/lib/auth/session";

SplashScreen.preventAutoHideAsync();

/**
 * Root of the app: loads the fonts and the saved session behind the splash screen, then shows the screens this person
 * may see. When that changes (signed in, name given, signed out), expo-router moves to the right screen by itself.
 * Dark only, like the web.
 */
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    DMMono_400Regular,
  });
  const stage = stageOf(useSession());
  // A font that fails to load must not leave the person on the splash screen: the system font takes over.
  const ready = (loaded || error !== null) && stage !== "loading";

  useEffect(() => {
    void startSession();
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <NavigationTheme>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
        <Stack.Protected guard={stage === "app"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="e/[code]" />
          <Stack.Screen name="queue/[id]" />
          <Stack.Screen name="events/new" />
          <Stack.Screen name="info/[page]" />
        </Stack.Protected>
        <Stack.Protected guard={stage === "sign-in"}>
          <Stack.Screen name="(auth)/login" />
          <Stack.Screen name="(auth)/verify" />
        </Stack.Protected>
        <Stack.Protected guard={stage === "name"}>
          <Stack.Screen name="(auth)/welcome" />
        </Stack.Protected>
      </Stack>
    </NavigationTheme>
  );
}
