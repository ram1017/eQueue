/**
 * One-time codes for sign-in by phone (SMS) or email (README "Rules for fairness"). The API and the web forms use the same numbers.
 */
export const OTP_LENGTH = 6;
/** A code works for 5 minutes. */
export const OTP_TTL_SECONDS = 5 * 60;
/** Wrong guesses allowed per code; the 6th attempt is refused even with the right code. */
export const OTP_MAX_TRIES = 5;
/** A new code can be requested 30 seconds after the last one. */
export const OTP_RESEND_SECONDS = 30;

/**
 * Abuse limits on sending codes, counted in Redis per fixed window. Each code costs an SMS or an email, so these also
 * cap the bill and protect the sending domain's reputation.
 * Not set by the README: chosen for F1, tune with real traffic.
 */
export const OTP_SEND_LIMITS = {
  /** Per phone number or email address. */
  perContact: { max: 5, windowSeconds: 60 * 60 },
  perIp: { max: 20, windowSeconds: 60 * 60 },
} as const;
/** Limit on verify attempts per IP, across contacts: stops one client guessing codes for many accounts. */
export const OTP_VERIFY_LIMIT_PER_IP = { max: 50, windowSeconds: 60 * 60 } as const;

export const OTP_PATTERN = /^\d{6}$/;

/**
 * A fresh code. `randomInt(max)` must return a uniform integer in [0, max): pass `crypto.randomInt` in the API
 * (never `Math.random`, which is predictable); tests pass a fixed function.
 */
export function generateOtp(randomInt: (max: number) => number): string {
  return String(randomInt(10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}
