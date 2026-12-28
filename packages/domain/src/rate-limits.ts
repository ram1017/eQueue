/**
 * Every abuse limit in one place, counted in Redis per fixed window (`RateLimitService`, keys `rl:{action}:{subject}`).
 * Per-IP limits are wide on purpose: a venue's Wi-Fi and Indian mobile carriers put hundreds of people behind one IP,
 * so the per-account limits do the real work (every account is a verified phone or email). Tune with real traffic.
 */
export interface RateLimitWindow {
  max: number;
  windowSeconds: number;
}

/**
 * Sending codes (`POST /auth/otp/send`). Each code costs an SMS or an email, so these also cap the bill and protect the
 * sending domain's reputation.
 */
export const OTP_SEND_LIMITS = {
  /** Per phone number or email address. */
  perContact: { max: 5, windowSeconds: 60 * 60 },
  perIp: { max: 20, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitWindow>;

/** Verify attempts per IP, across contacts: stops one client guessing codes for many accounts. */
export const OTP_VERIFY_LIMIT_PER_IP = { max: 50, windowSeconds: 60 * 60 } as const satisfies RateLimitWindow;

/**
 * Opening an event by its code (`GET /events/by-code/:code`). Keys `rl:lookup:user:{userId}`, `rl:lookup:ip:{ip}`, and
 * `rl:lookup-miss:user:{userId}` counted only when no event has that code.
 */
export const EVENT_LOOKUP_LIMITS = {
  /** Browsing and refreshing event pages: about one a second for a minute. */
  perUser: { max: 60, windowSeconds: 60 },
  /** A crowd scanning the same QR on one network. */
  perIp: { max: 600, windowSeconds: 60 },
  /** Wrong codes: a few typos are fine, steady misses mean someone is guessing codes. */
  missesPerUser: { max: 20, windowSeconds: 10 * 60 },
} as const satisfies Record<string, RateLimitWindow>;

/**
 * Joining a queue (`POST /events/by-code/:code/bookings`), counted on every attempt, refused or not.
 * Keys `rl:join:user:{userId}`, `rl:join:ip:{ip}`. One booking per person per event is a separate rule (the join script).
 */
export const JOIN_LIMITS = {
  /** Joining, leaving and joining again: plenty for a person, too few to churn a line. Refused tries count too. */
  perUser: { max: 10, windowSeconds: 60 * 60 },
  /** A rush at the venue's entrance, everyone on the same network. */
  perIp: { max: 300, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitWindow>;

/**
 * Searching and suggestions (`GET /events?q=`, `GET /events/discover`), counted together. Keys `rl:search:user:{userId}`,
 * `rl:search:ip:{ip}`. Search shows event codes, so it must not become a way to list every code quickly.
 */
export const SEARCH_LIMITS = {
  /** Typing in the search box sends a request per pause: about one a second for a minute is plenty. */
  perUser: { max: 60, windowSeconds: 60 },
  /** Many people on one network. */
  perIp: { max: 600, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitWindow>;
