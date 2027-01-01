import type { BookingSummary } from "@equeue/contracts";
import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSession } from "@/lib/auth/session";
import { displayName } from "@/lib/format/person";

/** Its height, for the words above it. */
export const PASS_HEIGHT = 214;

/** What you show at the entrance on your turn. It slides up as the lime floods the screen. */
export function Pass({ booking, bottom }: { booking: BookingSummary; bottom: number }) {
  const current = useSession();
  const name = displayName(current.status === "signed-in" ? current.me.name : null);
  const up = useSharedValue(0);
  useEffect(() => {
    up.set(withTiming(1, { duration: 550, easing: Easing.bezier(0.2, 0.85, 0.25, 1) }));
  }, [up]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: `${(1 - up.get()) * 130}%` }] }));

  return (
    <Animated.View style={[{ position: "absolute", left: 16, right: 16, bottom }, slide]}>
      <View aria-label="Your pass" className="rounded-[1.875rem] bg-ink p-6">
        <View className="flex-row justify-between gap-4">
          <View className="shrink">
            <Text className="font-body text-sm text-muted">Name</Text>
            <Text numberOfLines={1} className="mt-0.5 font-display text-[1.75rem] leading-tight text-text">
              {name}
            </Text>
          </View>
          {booking.event.maxGroupSize > 1 && (
            <View className="items-end">
              <Text className="font-body text-sm text-muted">Group</Text>
              <Text className="mt-0.5 font-display text-[1.75rem] leading-tight text-text">{booking.partySize}</Text>
            </View>
          )}
        </View>
        <View className="mt-5 border-t border-line pt-4">
          <Text className="font-body text-sm text-muted">Event code</Text>
          <Text className="mt-0.5 font-code text-[2.5rem] leading-tight tracking-[0.14em] text-lime">{booking.event.code}</Text>
        </View>
      </View>
    </Animated.View>
  );
}
