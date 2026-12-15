/** Length of the code a host shares with customers (README: "6-character code"). */
export const EVENT_CODE_LENGTH = 6;

/** Uppercase letters and digits, exactly `EVENT_CODE_LENGTH` long. */
export const EVENT_CODE_PATTERN = /^[A-Z0-9]{6}$/;

/**
 * Turns whatever a person typed or pasted into the shape of a code:
 * uppercase, letters and digits only, cut at `EVENT_CODE_LENGTH`.
 * "xd3-t2j9" -> "XD3T2J"
 */
export function normalizeEventCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, EVENT_CODE_LENGTH);
}

/** True only for a complete, well-formed code. */
export function isEventCode(value: string): boolean {
  return EVENT_CODE_PATTERN.test(value);
}
