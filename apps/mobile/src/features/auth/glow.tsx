import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Mask, RadialGradient, Rect, Stop } from "react-native-svg";
import { softDisc } from "./soft-disc";
import { type ThemeColors, withThemeColors } from "./theme-colors";

// The web's two lights behind the sign-in pages (app/(auth)/layout.tsx), at the same sizes and places.
/** `size-[36rem] -top-40 bg-mint/10 blur-3xl`: tints the top half of the screen. */
const WIDE = softDisc(288, 64);
const WIDE_CENTRE_Y = 128;
/** `size-56 -top-20 -right-24 blur-2xl`, lime to mint: the light in the corner, which drifts slowly. */
const CORNER = softDisc(112, 40);
const CORNER_CENTRE = { fromRight: 16, y: 32 };

function GlowLights({ fromStyle, toStyle }: ThemeColors) {
  const { width } = useWindowDimensions();
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.set(withRepeat(withTiming(1, { duration: 4500, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [drift]);
  const float = useAnimatedStyle(() => ({
    transform: [{ translateX: drift.get() * 9 }, { translateY: drift.get() * -13 }, { scale: 1 + drift.get() * 0.08 }],
  }));
  const from = fromStyle?.color;
  const to = toStyle?.color;
  if (!from || !to) return null;

  const c = CORNER.size;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Svg width={width} height={WIDE_CENTRE_Y + WIDE.size}>
        <Defs>
          <RadialGradient id="wide" gradientUnits="userSpaceOnUse" cx={width / 2} cy={WIDE_CENTRE_Y} r={WIDE.size}>
            {WIDE.stops.map((stop) => (
              <Stop key={stop.opacity} offset={stop.offset} stopColor={to} stopOpacity={stop.opacity * 0.1} />
            ))}
          </RadialGradient>
        </Defs>
        <Circle cx={width / 2} cy={WIDE_CENTRE_Y} r={WIDE.size} fill="url(#wide)" />
      </Svg>
      <Animated.View style={[{ position: "absolute", left: width - CORNER_CENTRE.fromRight - c, top: CORNER_CENTRE.y - c }, float]}>
        <Svg width={c * 2} height={c * 2}>
          <Defs>
            <RadialGradient id="fade" gradientUnits="userSpaceOnUse" cx={c} cy={c} r={c}>
              {CORNER.stops.map((stop) => (
                <Stop key={stop.opacity} offset={stop.offset} stopColor="white" stopOpacity={stop.opacity} />
              ))}
            </RadialGradient>
            <LinearGradient id="tint" gradientUnits="userSpaceOnUse" x1={c - 112} y1={c - 112} x2={c + 112} y2={c + 112}>
              <Stop offset="0" stopColor={from} stopOpacity={0.4} />
              <Stop offset="0.5" stopColor={to} stopOpacity={0.25} />
              <Stop offset="1" stopColor={to} stopOpacity={0} />
            </LinearGradient>
            <Mask id="round" maskUnits="userSpaceOnUse" x="0" y="0" width={c * 2} height={c * 2}>
              <Rect width={c * 2} height={c * 2} fill="url(#fade)" />
            </Mask>
          </Defs>
          <Rect width={c * 2} height={c * 2} fill="url(#tint)" mask="url(#round)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export const Glow = withThemeColors(GlowLights);
