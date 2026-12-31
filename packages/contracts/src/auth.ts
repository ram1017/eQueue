import { EMAIL_MAX_LENGTH, OTP_PATTERN } from "@equeue/domain";
import { z } from "zod";
import { MeSchema } from "./users.js";

/** What the login form's one field sends: an email address. Stored trimmed and lower-cased (`parseEmail` in domain). */
export const SignInEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter your email address").max(EMAIL_MAX_LENGTH));

/** `POST /auth/otp/send` (public). Emails a 6-digit code. */
export const SendOtpRequestSchema = z.object({ email: SignInEmailSchema });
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
  email: SignInEmailSchema,
  code: z.string().regex(OTP_PATTERN, "The code is 6 digits"),
});
export type VerifyOtpRequest = z.infer<typeof VerifyOtpRequestSchema>;

/**
 * `POST /auth/app/verify` (public): the same code check for the phone app, which has no cookie. Takes a
 * `VerifyOtpRequest`. The app keeps `token` in the phone's encrypted storage and sends it as `Authorization: Bearer`.
 */
export const AppSessionSchema = z.object({ token: z.string().min(1), me: MeSchema });
export type AppSession = z.infer<typeof AppSessionSchema>;

/** Stable error codes the auth routes answer with, so clients can show the right message. */
export const AuthErrorCodeSchema = z.enum([
  "RATE_LIMITED",
  "RESEND_TOO_SOON",
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_TOO_MANY_TRIES",
  /** The email could not be sent. */
  "SEND_FAILED",
]);
export type AuthErrorCode = z.infer<typeof AuthErrorCodeSchema>;
