import { type ReactNode, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

/** A little past its mark and back, like liquid. */
const SLOSH = { mass: 1, stiffness: 100, damping: 9 };
/** Height of the ripples, up and down from the level: at rest, when the line moves, and on your turn. */
const CALM = 3;
const STIRRED = 15;
const FLOOD = 26;

type LimeStageProps = {
  width: number;
  height: number;
  /** Where the lime's top stands, in px from the top. A new value makes it slosh there. */
  level: number;
  /** On your turn the lime comes with a bigger wave. */
  flood: boolean;
  /** The words on the stage. Drawn twice: on the dark, and in ink where the lime covers them. */
  children: (onLime: boolean) => ReactNode;
};

/**
 * The lime that rises behind the words. Two wave shapes slide sideways over a plain block, and only positions and sizes
 * change, so it is cheap on any phone. It comes to rest a few seconds after each change: people wait here for a long
 * time, and a wave that never stops would empty the battery.
 */
export function LimeStage({ width, height, level, flood, children }: LimeStageProps) {
  const y = useSharedValue(height + 40);
  const ripple = useSharedValue(CALM);
  const drift = useSharedValue(0);
  const travelled = useRef(0);
  const still = useReducedMotion();

  useEffect(() => {
    y.set(withSpring(level, SLOSH));
    if (still) return;
    travelled.current += 640;
    ripple.set(withSequence(withTiming(flood ? FLOOD : STIRRED, { duration: 150 }), withTiming(CALM, { duration: 2600, easing: Easing.out(Easing.cubic) })));
    drift.set(withTiming(travelled.current, { duration: 9000, easing: Easing.out(Easing.quad) }));
  }, [drift, flood, level, ripple, still, y]);

  const block = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() + ripple.get() - 1 }] }));
  // The inked words move up exactly as much as their window moves down, so they stay over the others.
  const inkWindow = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const inkWords = useAnimatedStyle(() => ({ transform: [{ translateY: -y.get() }] }));

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={StyleSheet.absoluteFill}>{children(false)}</View>
      <Wave y={y} ripple={ripple} drift={drift} screenWidth={width} length={330} share={1} speed={1} />
      <Wave y={y} ripple={ripple} drift={drift} screenWidth={width} length={154} share={0.6} speed={-0.6} />
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: height + 120 }, block]}>
        <View className="flex-1 bg-lime" />
      </Animated.View>
      <Animated.View aria-hidden style={[{ position: "absolute", left: 0, right: 0, top: 0, height: height + 120, overflow: "hidden" }, inkWindow]}>
        <Animated.View style={[{ width, height }, inkWords]}>{children(true)}</Animated.View>
      </Animated.View>
    </View>
  );
}

type WaveProps = {
  y: SharedValue<number>;
  ripple: SharedValue<number>;
  drift: SharedValue<number>;
  screenWidth: number;
  /** One wave, crest to crest. */
  length: number;
  /** Its height next to the ripple's. Drawn into the shape, so both waves reach down to the block and leave no gap. */
  share: number;
  /** Its pace next to the drift's; negative goes left. */
  speed: number;
};

function Wave({ y, ripple, drift, screenWidth, length, share, speed }: WaveProps) {
  const width = screenWidth + length;
  const move = useAnimatedStyle(() => {
    const shift = (((drift.get() * speed) % length) + length) % length;
    return { transform: [{ translateX: shift - length }, { translateY: y.get() - FLOOD }, { scaleY: ripple.get() / FLOOD }] };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width, height: FLOOD * 2 }, move]}>
      <Svg width={width} height={FLOOD * 2} className="text-lime">
        <Path d={wavePath(width, length, share)} fill="currentColor" />
      </Svg>
    </Animated.View>
  );
}

/** A sine line across the box's middle, filled down to its bottom. It repeats every `length`, so it can slide for ever. */
function wavePath(width: number, length: number, share: number): string {
  let path = `M0 ${FLOOD * 2}`;
  for (let x = 0; x <= width + 8; x += 8) path += ` L${x} ${(FLOOD * (1 + share * Math.sin((x / length) * 2 * Math.PI))).toFixed(1)}`;
  return `${path} L${width + 8} ${FLOOD * 2} Z`;
}
