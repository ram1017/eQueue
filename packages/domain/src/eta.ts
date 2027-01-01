/**
 * Waiting-time rules (F4). The pace is minutes per booking: it starts from the host's own figure (if set) and learns
 * from each serve. A group is served as one, so it counts once, whatever its size.
 *
 *   wait = (bookings ahead + the one being served) × pace
 */

/** How long before the expected turn we ask people to be there. */
export const ARRIVAL_BUFFER_MINUTES = 5;

/** Share of each new sample in the pace (the rest is the old pace): steady, but follows a real change in a few serves. */
const PACE_WEIGHT = 0.3;
/** A sample longer than this many times the pace (a break, a long talk) counts as this many. */
const SAMPLE_CAP = 3;

/**
 * Not used for the wait now (a group counts once); kept for hosts who may later want waits per person.
 *
 * People ahead of you, from the line's running counts, without reading the line (exact, any line length):
 *
 *   people ahead = servingPartySize + peopleBefore − front − goneBefore
 *
 * - `peopleBefore`: everyone who had joined the event before you, fixed when you joined (`joined` at that moment).
 * - `front`: people who have left the line from its front (called, or gone from the very front).
 * - `goneBefore`: people who left from the middle of the line, ahead of you, that the front has not passed yet.
 * What remains of `peopleBefore` is exactly the people still waiting ahead of you; the party being served is added on.
 */
export function peopleAhead(args: {
  servingPartySize: number | null;
  peopleBefore: number;
  front: number;
  goneBefore: number;
}): number {
  return Math.max(0, (args.servingPartySize ?? 0) + args.peopleBefore - args.front - args.goneBefore);
}

/** Minutes until your turn, rounded up; `null` while the pace is unknown. */
export function etaMinutes(bookings: number, minPerBooking: number | null): number | null {
  if (minPerBooking === null) return null;
  // The small tolerance stops float error from adding a whole minute: 25 × 2.2 is 55.00000000000001 in JavaScript.
  return Math.max(0, Math.ceil(bookings * minPerBooking - 1e-9));
}

/** The latest sensible time to be there (ISO): a few minutes before the expected turn, but not before now. */
export function arriveBy(nowMs: number, eta: number | null): string | null {
  if (eta === null) return null;
  return new Date(nowMs + Math.max(eta - ARRIVAL_BUFFER_MINUTES, 0) * 60_000).toISOString();
}

/** The pace after one more serve, which took `sampleMinutes`. */
export function nextPace(current: number | null, sampleMinutes: number): number {
  if (current === null) return sampleMinutes;
  const sample = Math.min(sampleMinutes, SAMPLE_CAP * current);
  return PACE_WEIGHT * sample + (1 - PACE_WEIGHT) * current;
}
