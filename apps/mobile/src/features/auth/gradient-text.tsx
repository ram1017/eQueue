import { useId } from "react";
import { Text } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from "react-native-svg";
import { type ThemeColors, withThemeColors } from "./theme-colors";

// The line at the web's size (text-4xl, tracking-tight); a narrower phone scales it down instead of wrapping it.
const LINE = { width: 304, height: 38, fontSize: 36, baseline: 30 };

/**
 * One line of heading with a gradient across the letters. React Native cannot clip a background to text, so it is
 * drawn as SVG. Without the two colours it is plain lime text, never invisible.
 */
function GradientLine({ children, fromStyle, toStyle }: ThemeColors & { children: string }) {
  const from = fromStyle?.color;
  const to = toStyle?.color;
  // Two of these can be on screen at once (sign-in under the code screen), and each needs its own gradient.
  const id = `line-${useId().replace(/\W/g, "")}`;
  if (!from || !to) return <Text className="font-display text-4xl leading-[1.05] tracking-tight text-lime">{children}</Text>;
  return (
    <Svg
      width="100%"
      height={LINE.height}
      viewBox={`0 0 ${LINE.width} ${LINE.height}`}
      preserveAspectRatio="xMinYMid meet"
      style={{ maxWidth: LINE.width }}
    >
      <Defs>
        <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={LINE.width} y2="0">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <SvgText fill={`url(#${id})`} x="0" y={LINE.baseline} fontFamily="SpaceGrotesk_600SemiBold" fontSize={LINE.fontSize} letterSpacing={-0.9}>
        {children}
      </SvgText>
    </Svg>
  );
}

export const GradientText = withThemeColors(GradientLine);
