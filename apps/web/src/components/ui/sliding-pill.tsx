import type { IndicatorBox } from "@/lib/ui/use-sliding-indicator";

export type SlidingPillProps = {
  box: IndicatorBox;
  /** Key of the item it sits on: a new key replays the landing animation. */
  activeKey: string;
  /** Only animate the landing after the person tapped; never on page load. */
  bounce: boolean;
  /** "start" / "end" when that item is the first / last of the row: it must stop at the wall, not pass it. */
  edge: "start" | "end" | null;
  /** Shape, matching the items, e.g. "rounded-full". */
  shape: string;
};

/**
 * The lime highlight that travels between tabs (transform, plus width on this one absolutely positioned element,
 * which moves nothing else, so no layout shift).
 * Middle items: a spring slide that overshoots a little, then a squash as it lands.
 * First / last item: a slide that speeds up into the row's end and stops exactly there (340ms), then a
 * flatten-and-rebound against that wall, anchored on the wall side so it never leaves the row.
 * The landing animations are delayed to start on arrival (see `--animate-pill-*`), not on tap.
 * Reduced motion: it jumps without animating.
 */
export function SlidingPill({ box, activeKey, bounce, edge, shape }: SlidingPillProps) {
  const landing = !bounce
    ? ""
    : edge === "start"
      ? "animate-pill-wall origin-left"
      : edge === "end"
        ? "animate-pill-wall origin-right"
        : "animate-pill-pop";

  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute top-1 bottom-1 left-0 ${shape} will-change-transform
        transition-[transform,width] motion-reduce:transition-none ${edge ? "duration-[340ms] ease-wall" : "duration-500 ease-spring"}`}
      style={{ width: box.width, transform: `translateX(${box.left}px)` }}
    >
      <span
        key={activeKey}
        className={`block size-full ${shape} bg-lime shadow-[0_4px_14px_-4px] shadow-lime/40 ${landing} motion-reduce:animate-none`}
      />
    </span>
  );
}
