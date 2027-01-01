/**
 * The word for what a queue counts. Every number about a line (ahead, waiting) counts bookings. When the event allows
 * one person per booking, a booking is a person; when it allows more, it is a group, whatever its size.
 */
export function queueUnit(maxGroupSize: number, count: number): "person" | "people" | "group" | "groups" {
  if (maxGroupSize > 1) return count === 1 ? "group" : "groups";
  return count === 1 ? "person" : "people";
}
