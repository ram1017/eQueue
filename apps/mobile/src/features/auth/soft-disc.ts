/** How much of a blurred edge is left at each distance from it, in blur widths (the normal distribution). */
const FALLOFF = [
  [-3, 1],
  [-2, 0.977],
  [-1.5, 0.933],
  [-1, 0.841],
  [-0.5, 0.691],
  [0, 0.5],
  [0.5, 0.309],
  [1, 0.159],
  [1.5, 0.067],
  [2, 0.023],
  [3, 0],
] as const;

/**
 * A round light as the web draws it (a disc with CSS `blur`), as stops for a radial gradient: React Native has no blur
 * that works on every phone. `size` is how far the light reaches from its centre; offsets are fractions of it.
 */
export function softDisc(radius: number, blur: number): { size: number; stops: { offset: number; opacity: number }[] } {
  const size = radius + 3 * blur;
  return { size, stops: FALLOFF.map(([distance, opacity]) => ({ offset: Math.max(0, radius + distance * blur) / size, opacity })) };
}
