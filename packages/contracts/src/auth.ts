import { isValidContact, OTP_PATTERN } from "@equeue/domain";
import { z } from "zod";

/**
 * What the login form's one field sends: an Indian mobile number or an email address, as typed.
 * The API reads it with `parseContact` from @equeue/domain (an @ means email).
 */
export const ContactSchema = z
  .string()
  .max(320)
  .refine(isValidContact, "Enter a 10-digit mobile number or an email address");

export const ContactChannelSchema = z.enum(["phone", "email"]);
export type ContactChannelName = z.infer<typeof ContactChannelSchema>;

/** `POST /auth/otp/send` (public). Phones get an SMS, emails an email. */
export const SendOtpRequestSchema = z.object({ contact: ContactSchema });
export type SendOtpRequest = z.infer<typeof SendOtpRequestSchema>;

export const SendOtpResponseSchema = z.object({
  /** Where the code went, so the screen can say "check your messages" or "check your inbox". */
  channel: ContactChannelSchema,
  /** Seconds until another code may be requested. */
  resendAfterSec: z.number().int().positive(),
  /** Seconds the code stays valid. */
  expiresInSec: z.number().int().positive(),
});
export type SendOtpResponse = z.infer<typeof SendOtpResponseSchema>;

/** `POST /auth/otp/verify` (public). Success sets the session cookie and answers with `Me`. */
export const VerifyOtpRequestSchema = z.object({
  contact: ContactSchema,
  code: z.string().regex(OTP_PATTERN, "The code is 6 digits"),
});
export type VerifyOtpRequest = z.infer<typeof VerifyOtpRequestSchema>;

/** Stable error codes the auth routes answer with, so clients can show the right message. */
export const AuthErrorCodeSchema = z.enum([
  "RATE_LIMITED",
  "RESEND_TOO_SOON",
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_TRIES",
  /** The SMS or email could not be sent (replaces SMS_FAILED). */
  "SEND_FAILED",
]);
export type AuthErrorCode = z.infer<typeof AuthErrorCodeSchema>;
