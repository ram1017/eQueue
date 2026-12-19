import { PHONE_COUNTRY_CODE, redactPhone } from "./phone.js";

/**
 * Where a sign-in code goes. People type one field, "Mobile number or email"; anything with an @ is an email,
 * anything else must be an Indian mobile number. A phone and an email are separate accounts (no linking yet).
 */
export type ContactChannel = "phone" | "email";

/** A contact in its stored form: phone as E.164 (`+919876543210`), email trimmed and lower-cased. */
export interface Contact {
  channel: ContactChannel;
  address: string;
}

/** RFC 5321 caps an address at 254 characters. */
export const EMAIL_MAX_LENGTH = 254;

/**
 * Deliberately loose: one @, no spaces, a dot in the domain. The real check is that the code arrives.
 * Stricter patterns reject real addresses (plus signs, long domains, new TLDs).
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;

/** Only what people type around a phone number: digits, spaces, +, -, dots and brackets. */
const PHONE_CHARACTERS = /^[\d\s+\-.()]+$/;

/**
 * Reads what the person typed. `null` when it is neither a valid email nor a valid mobile number.
 * Phones: "98765 43210", "+91 98765-43210" and "09876543210" all give `+919876543210`; extra digits are refused
 * (unlike `cleanPhone`, which trims input while typing).
 */
export function parseContact(input: string): Contact | null {
  const value = input.trim();
  if (value.includes("@")) {
    const email = value.toLowerCase();
    return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email) ? { channel: "email", address: email } : null;
  }
  if (!PHONE_CHARACTERS.test(value)) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? { channel: "phone", address: `${PHONE_COUNTRY_CODE}${digits}` } : null;
}

export function isValidContact(input: string): boolean {
  return parseContact(input) !== null;
}

/** For logs and screens: never the full address. "+919876543210" -> "+91•••••••210", "asha@gmail.com" -> "a•••@gmail.com". */
export function redactContact(contact: Contact): string {
  if (contact.channel === "phone") return redactPhone(contact.address);
  const at = contact.address.lastIndexOf("@");
  return `${contact.address.slice(0, 1)}•••${contact.address.slice(at)}`;
}
