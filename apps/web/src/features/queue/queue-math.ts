/** Boxes drawn before the lane collapses into "+N more". */
export const LANE_MAX_BOXES = 10;

export type LaneLayout = {
  /** Numbered boxes to draw: 1..boxes. Box 1 is at the front: being served, or next. */
  boxes: number;
  /** People hidden behind the dots. */
  hidden: number;
  /** The viewer's place in line: everyone ahead, plus one. */
  youPosition: number;
};

/** First 10 people as boxes, the rest as "+N more", then the viewer. */
export function buildLane(ahead: number, maxBoxes = LANE_MAX_BOXES): LaneLayout {
  const boxes = Math.min(ahead, maxBoxes);
  return { boxes, hidden: ahead - boxes, youPosition: ahead + 1 };
}

/**
 * How far the line has moved since booking, 0-100:
 * progress = (aheadAtJoin - ahead) / aheadAtJoin
 * With no usable starting size the bar is empty until it is the viewer's turn.
 */
export function progressPercent(ahead: number, aheadAtJoin: number | null): number {
  if (aheadAtJoin === null || aheadAtJoin <= 0) return ahead === 0 ? 100 : 0;
  const moved = ((aheadAtJoin - ahead) / aheadAtJoin) * 100;
  return Math.round(Math.min(100, Math.max(0, moved)));
}
