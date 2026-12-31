import { Easing, type SharedValue, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { useMemo, useRef } from "react";

export const HOME_TABS = [
  { label: "Upcoming", href: "/" },
  { label: "Search", href: "/search" },
  { label: "Activity", href: "/activity" },
] as const;

export type PillMotion = {
  /** Which tab the pill is on: 0, 1 or 2, and anything between while it slides. */
  position: SharedValue<number>;
  scaleX: SharedValue<number>;
  scaleY: SharedValue<number>;
  /** The side the squash pushes against. */
  origin: SharedValue<"left" | "center" | "right">;
  moveTo: (index: number) => void;
};

// The web's timings and curves (theme.css: ease-spring, ease-wall, pill-pop, pill-wall).
const SPRING = { duration: 500, easing: Easing.bezier(0.34, 1.45, 0.64, 1) };
const WALL = { duration: 340, easing: Easing.bezier(0.45, 0.1, 0.8, 0.55) };
const POP = Easing.bezier(0.3, 1.5, 0.6, 1);
const REBOUND = Easing.bezier(0.25, 1, 0.5, 1);

/**
 * The lime pill of the home tabs. Upcoming, Search and Activity are three screens that each draw it, so its motion is
 * shared between them: it slides on while the screen underneath changes.
 */
export function usePillMotion(): PillMotion {
  const position = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const origin = useSharedValue<"left" | "center" | "right">("center");
  const target = useRef(0);

  return useMemo(
    () => ({
      position,
      scaleX,
      scaleY,
      origin,
      moveTo(index: number) {
        if (target.current === index) return;
        target.current = index;
        if (index > 0 && index < HOME_TABS.length - 1) {
          // Middle: overshoots a little, then a squash as it lands.
          origin.set("center");
          position.set(withTiming(index, SPRING));
          scaleX.set(land(0.94, 240, [1.04, 180], [1, 220], POP));
          scaleY.set(land(0.86, 240, [1.06, 180], [1, 220], POP));
        } else {
          // First or last: speeds into the wall, flattens against it and rebounds, never past it.
          origin.set(index === 0 ? "left" : "right");
          position.set(withTiming(index, WALL));
          scaleX.set(land(1, 340, [0.85, 118], [1.03, 134], REBOUND, 168));
          scaleY.set(land(1, 340, [1.07, 118], [0.98, 134], REBOUND, 168));
        }
      },
    }),
    [origin, position, scaleX, scaleY],
  );
}

type Step = [to: number, duration: number];

/** Holds `from` until the pill arrives, then goes through the steps; with `settle`, back to 1 at the end. */
function land(from: number, arrival: number, first: Step, second: Step, easing: typeof POP, settle?: number) {
  const step = ([to, duration]: Step) => withTiming(to, { duration, easing });
  const steps = settle === undefined ? [step(first), step(second)] : [step(first), step(second), step([1, settle])];
  return withSequence(withTiming(from, { duration: 0 }), withDelay(arrival, withSequence(...steps)));
}
