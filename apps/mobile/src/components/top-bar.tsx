import { useRouter } from "expo-router";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";
import { Logo } from "@/components/logo";
import { useSession } from "@/lib/auth/session";
import { displayName, getInitials } from "@/lib/format/person";

/** The web's top bar: brand, profile button, and a line along its bottom edge that fills as the page scrolls (0 to 1). */
export function TopBar({ scrolled }: { scrolled: SharedValue<number> }) {
  const router = useRouter();
  const current = useSession();
  const name = displayName(current.status === "signed-in" ? current.me.name : null);

  return (
    <View>
      <View className="h-16 flex-row items-center justify-between px-4">
        <Pressable role="link" aria-label="eQueue home" onPress={() => router.navigate("/")}>
          <Logo size="sm" />
        </Pressable>
        <Pressable role="link" aria-label={`Profile, ${name}`} onPress={() => router.navigate("/me")} className="active:opacity-80">
          <View className="size-11 items-center justify-center rounded-full bg-lime bg-linear-to-br from-lime to-mint shadow-[0_0_0_4px] shadow-lime/10">
            <Text className="font-display-bold text-sm text-ink">{getInitials(name)}</Text>
          </View>
        </Pressable>
      </View>
      <View className="h-px bg-line" />
      <ScrollLine scrolled={scrolled} />
    </View>
  );
}

function ScrollLine({ scrolled }: { scrolled: SharedValue<number> }) {
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (scrolled.get() - 1) * width }] }));
  if (still) return null;

  return (
    <View pointerEvents="none" className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
      <Animated.View style={[{ flex: 1 }, fill]}>
        <View className="absolute inset-0 bg-linear-to-r from-lime/0 via-lime/40 to-lime" />
        <View className="absolute inset-y-0 right-0 w-24 bg-linear-to-r from-lime/0 to-lime-soft" />
      </Animated.View>
    </View>
  );
}
