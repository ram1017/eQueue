import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Icon, type IconName } from "@/components/icon";
import { Spinner } from "@/components/spinner";

const VARIANTS = {
  lime: { box: "bg-lime", edge: "shadow-[0_8px_30px_-8px]", glow: "shadow-lime/50", off: "shadow-transparent", text: "text-ink", ring: "border-ink", fill: "bg-ink/15" },
  // A thin ring drawn outside the button, like the web's `ring-1`, so it takes no room.
  ghost: { box: "", edge: "shadow-[0_0_0_1px]", glow: "shadow-line", off: "shadow-line", text: "text-text", ring: "border-text", fill: "bg-lime/15" },
  danger: { box: "bg-alert/15 border border-alert/40", edge: "", glow: "", off: "", text: "text-alert", ring: "border-alert", fill: "bg-alert/25" },
} as const;

type ButtonProps = {
  children: string;
  onPress: () => void;
  variant?: keyof typeof VARIANTS;
  icon?: IconName;
  /** Working: a fill sweeps across and a ring spins. The button stays full colour, not faded like disabled. */
  loading?: boolean;
  disabled?: boolean;
  /** Place in its row, e.g. `flex-1`. */
  className?: string;
};

/** The web's pill button. It fills its column; in a row, give it `flex-1` or it takes its text's width. */
export function Button({
  children,
  onPress,
  variant = "lime",
  icon,
  loading = false,
  disabled = false,
  className = "",
}: ButtonProps) {
  const look = VARIANTS[variant];
  return (
    <Pressable
      role="button"
      onPress={onPress}
      disabled={disabled || loading}
      aria-disabled={disabled || loading}
      aria-busy={loading}
      className={`rounded-full active:scale-[0.97] ${look.edge} ${disabled ? `opacity-45 ${look.off}` : `opacity-100 ${look.glow}`} ${className}`}
    >
      <View className={`min-h-12 flex-row items-center justify-center gap-2 overflow-hidden rounded-full px-6 ${look.box}`}>
        {loading && <BusyFill className={look.fill} />}
        {loading ? <Spinner className={look.ring} /> : icon && <Icon name={icon} size={20} className={look.text} />}
        <Text className={`font-body-semibold text-base ${look.text}`}>{children}</Text>
      </View>
    </Pressable>
  );
}

/** Rushes, then creeps towards the end until the work is done (the web's `progress-fill`). */
function BusyFill({ className }: { className: string }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(0.92, { duration: 3000, easing: Easing.bezier(0.1, 0.75, 0.3, 1) }));
  }, [progress]);
  const grow = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, bottom: 0, left: 0 }, grow]}>
      <View className={`flex-1 ${className}`} />
    </Animated.View>
  );
}
