/**
 * Phone numbers. v1 accepts Indian mobile numbers only: 10 digits starting with 6-9.
 * Clients send the 10 digits; the API stores the E.164 form (`+919876543210`), which is the user's identity.
 */
export const PHONE_COUNTRY_CODE = "+91";

/** Exactly 10 digits, the first one 6-9. */
export const MOBILE_PATTERN = /^[6-9]\d{9}$/;

/** Digits only, without a leading 91 or 0, cut at 10 digits. "+91 98765-43210" -> "9876543210". */
export function cleanPhone(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** True for a complete, well-formed mobile number (the cleaned 10 digits). */
export function isValidPhone(digits: string): boolean {
  return MOBILE_PATTERN.test(digits);
}

/** The stored form: "9876543210" -> "+919876543210". `null` when the digits are not a valid mobile. */
export function toE164(digits: string): string | null {
  return isValidPhone(digits) ? `${PHONE_COUNTRY_CODE}${digits}` : null;
}

/** For logs and messages: never the full number. "+919876543210" -> "+91•••••••210". */
export function redactPhone(e164: string): string {
  return `${e164.slice(0, 3)}•••••••${e164.slice(-3)}`;
}
