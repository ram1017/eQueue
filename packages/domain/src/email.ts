/**
 * Sign-in is by email only (SMS dropped 2026-12-28: no SMS route in India for now). The email address is the
 * person's identity, stored trimmed and lower-cased.
 */

/** RFC 5321 caps an address at 254 characters. */
export const EMAIL_MAX_LENGTH = 254;

/**
 * Deliberately loose: one @, no spaces, a dot in the domain. The real check is that the code arrives.
 * Stricter patterns reject real addresses (plus signs, long domains, new TLDs).
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;

/** The stored form of what the person typed, or `null` when it is not an email address. */
export function parseEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email) ? email : null;
}

export function isValidEmail(input: string): boolean {
  return parseEmail(input) !== null;
}

/** For logs: never the full address. "asha@gmail.com" -> "a•••@gmail.com". */
export function redactEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}
