// Phone rules live in @equeue/domain (shared with the API); this file keeps the display helpers.
export { cleanPhone, isValidPhone } from "@equeue/domain";

/** 9876543210 -> "98765 43210" for display while typing. */
export function formatPhone(digits: string): string {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

/** 9876543210 -> "+91 98••• ••210" */
export function maskPhone(digits: string): string {
  if (digits.length !== 10) return "+91";
  return `+91 ${digits.slice(0, 2)}••• ••${digits.slice(7)}`;
}
