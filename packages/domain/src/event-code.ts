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

/** Letters and digits a person cannot misread: no 0/O and no 1/I. */
export const EVENT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * A fresh random code for a new event. `random` returns [0, 1) like `Math.random`, so tests can pin it.
 * Uniqueness is the database's job (`events.code UNIQUE`): on a clash, generate again.
 */
export function generateEventCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < EVENT_CODE_LENGTH; i++) {
    code += EVENT_CODE_ALPHABET[Math.floor(random() * EVENT_CODE_ALPHABET.length)];
  }
  return code;
}
