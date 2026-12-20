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

export const OTP_PATTERN = /^\d{6}$/;

/**
 * A fresh code. `randomInt(max)` must return a uniform integer in [0, max): pass `crypto.randomInt` in the API
 * (never `Math.random`, which is predictable); tests pass a fixed function.
 */
export function generateOtp(randomInt: (max: number) => number): string {
  return String(randomInt(10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}
