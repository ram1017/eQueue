/**
 * Redis key names of the live queue (docs/architecture.md, "Redis keys"). An event's keys share the hash tag
 * `{eventId}`, so a script that touches several of them still works if Redis is ever a cluster.
 */
export const queueKeys = {
  /** ZSET: member userId, score seq. Rank 0 is next up. Waiting people only. */
  queue: (eventId: string) => `queue:{${eventId}}`,
  /** Counter for the place in line: strict order, no ties. */
  seq: (eventId: string) => `seq:{${eventId}}`,
  /** HASH userId → group size. */
  party: (eventId: string) => `party:{${eventId}}`,
  /** HASH: status (and later avg_min, samples). The join script reads the status here. */
  stats: (eventId: string) => `stats:{${eventId}}`,
  /** HASH userId → bookingId of the ACTIVE booking. Removed when the booking ends, so the person can join again. */
  userBooking: (eventId: string) => `ub:{${eventId}}`,
  /** HASH of one active booking: eventId, userId, partySize, seq, joinedAt, aheadAtJoin. */
  booking: (bookingId: string) => `booking:${bookingId}`,
} as const;
