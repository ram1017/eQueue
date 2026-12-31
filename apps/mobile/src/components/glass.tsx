import { BlurView } from "expo-blur";
import type { ComponentRef, RefObject } from "react";
import { Platform, StyleSheet, View } from "react-native";

/** The view whose content shows blurred through the glass: a `BlurTargetView`. Android needs to be told which one. */
export type GlassTarget = RefObject<ComponentRef<typeof View> | null>;

/** Android can only blur smoothly from version 12 (API 31). Older phones get the solid colour. */
const CAN_BLUR = Platform.OS !== "android" || Platform.Version >= 31;
/** About the web's `backdrop-blur-xl`. The scale is different on each platform. */
const INTENSITY = Platform.select({ android: 25, ios: 60, default: 100 });

type GlassProps = {
  /** What is behind it. Without one, the solid colour. */
  target?: GlassTarget;
  /** The see-through colour over the blur, e.g. `bg-bg/70`. */
  className: string;
  /** The colour where blur is not possible: text behind it must not shine through. */
  solidClassName: string;
  radius?: number;
};

/** The web's frosted glass, as the background of a bar: put it first inside the bar. */
export function Glass({ target, className, solidClassName, radius = 0 }: GlassProps) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}>
      {CAN_BLUR && target ? (
        <>
          <BlurView
            blurTarget={target}
            blurMethod="dimezisBlurViewSdk31Plus"
            blurReductionFactor={1}
            intensity={INTENSITY}
            tint="systemUltraThinMaterialDark"
            style={StyleSheet.absoluteFill}
          />
          <View className={`absolute inset-0 ${className}`} />
        </>
      ) : (
        <View className={`absolute inset-0 ${solidClassName}`} />
      )}
    </View>
  );
}
