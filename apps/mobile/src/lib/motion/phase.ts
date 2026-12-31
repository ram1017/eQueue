/** How far one part of a longer animation is, 0 to 1, when the shared clock shows `ms`. */
export function phase(ms: number, start: number, duration: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (ms - start) / duration));
}
