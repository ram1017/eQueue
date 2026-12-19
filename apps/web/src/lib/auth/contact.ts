// Contact rules (phone or email) live in @equeue/domain, shared with the API; this file keeps the web helpers.
import type { Contact } from "@equeue/domain";

export { parseContact } from "@equeue/domain";

/** What `/verify?contact=` carries: the 10 digits of a phone, or the lower-cased email. */
export function contactParam(contact: Contact): string {
  return contact.channel === "phone" ? contact.address.slice(-10) : contact.address;
}

/**
 * Where the code went, for "We sent a 6-digit code to …". A phone is masked ("+91 98••• ••210"); an email is shown
 * whole, so the person can spot a typo before waiting for a code that will never arrive.
 */
export function contactDisplay(contact: Contact): string {
  if (contact.channel === "email") return contact.address;
  const digits = contact.address.slice(-10);
  return `+91 ${digits.slice(0, 2)}••• ••${digits.slice(7)}`;
}

/** The hint under the field when what was typed is not usable yet. */
export function contactHint(input: string): string {
  return input.includes("@") ? "Enter a valid email address." : "Enter a 10-digit mobile number or an email address.";
}
