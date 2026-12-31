import { BOTTOM_NAV } from "@/config/navigation";

/** Where a screen sits in the bottom bar, from the left. -1 when it is not in the bar. */
export function navIndex(routeName: string | undefined): number {
  return BOTTOM_NAV.findIndex((item) => item.route === routeName);
}

/** The sliding highlight's size and position: one slot wide, on top of the active item. */
export function highlightBox(index: number, rowWidth: number): { width: number; x: number } {
  const width = rowWidth / BOTTOM_NAV.length;
  return { width, x: Math.max(0, index) * width };
}

/** The first and last items sit against the bar's ends: the highlight stops there instead of overshooting. */
export function isAtEdge(index: number): boolean {
  return index <= 0 || index === BOTTOM_NAV.length - 1;
}
