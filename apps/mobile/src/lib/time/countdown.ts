/** Whole seconds until `endsAt` (epoch ms), never negative. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** "0:07". For waits under a minute. */
export function formatSeconds(seconds: number): string {
  return `0:${String(seconds).padStart(2, "0")}`;
}
