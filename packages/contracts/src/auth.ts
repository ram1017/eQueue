import { isValidPhone, OTP_PATTERN } from "@equeue/domain";
import { z } from "zod";

/** The 10 digits of an Indian mobile number, as the login form sends it (`cleanPhone` from @equeue/domain). */
export const PhoneSchema = z.string().refine(isValidPhone, "Enter a 10-digit mobile number");
export type Phone = z.infer<typeof PhoneSchema>;

/** `POST /auth/otp/send` (public). */
export const SendOtpRequestSchema = z.object({ phone: PhoneSchema });
export type SendOtpRequest = z.infer<typeof SendOtpRequestSchema>;

export const SendOtpResponseSchema = z.object({
  /** Seconds until another code may be requested. */
  resendAfterSec: z.number().int().positive(),
  /** Seconds the code stays valid. */
  expiresInSec: z.number().int().positive(),
});
export type SendOtpResponse = z.infer<typeof SendOtpResponseSchema>;

/** `POST /auth/otp/verify` (public). Success sets the session cookie and answers with `Me`. */
export const VerifyOtpRequestSchema = z.object({
  phone: PhoneSchema,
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
  "SMS_FAILED",
]);
export type AuthErrorCode = z.infer<typeof AuthErrorCodeSchema>;
