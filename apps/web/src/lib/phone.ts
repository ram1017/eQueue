// Indian mobile numbers for v1. Move to @equeue/contracts when the OTP API lands (F1).
const MOBILE = /^[6-9]\d{9}$/;

/** Keep digits only, drop a leading 91 or 0, cap at 10 digits. */
export function cleanPhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  if (d.length > 10 && d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}

export function isValidPhone(digits: string): boolean {
  return MOBILE.test(digits);
}

/** 9876543210 -> "98765 43210" for display while typing. */
export function formatPhone(digits: string): string {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

/** 9876543210 -> "+91 98••• ••210" */
export function maskPhone(digits: string): string {
  if (digits.length !== 10) return "+91";
  return `+91 ${digits.slice(0, 2)}••• ••${digits.slice(7)}`;
}
