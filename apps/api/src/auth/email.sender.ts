import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { redactContact } from '@equeue/domain';
import type { Env } from '../config/env.js';
import { otpEmail } from './otp-email.js';

/**
 * Sends a sign-in code by email. Like `SmsProvider`, code depends on this abstract class and `AuthModule` picks the
 * implementation: Resend when RESEND_API_KEY is set, otherwise the console (development only).
 * Throws when the email was not accepted; the caller answers SEND_FAILED.
 */
export abstract class EmailSender {
  abstract sendOtp(email: string, code: string, expiresInSec: number): Promise<void>;
}

/** Development only: prints the code in the API terminal. Refuses to start in production. */
@Injectable()
export class ConsoleEmailSender extends EmailSender {
  private readonly logger = new Logger('Email');

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    super();
    if (config.get('NODE_ENV', { infer: true }) === 'production') {
      throw new Error('ConsoleEmailSender cannot run in production: set RESEND_API_KEY');
    }
  }

  sendOtp(email: string, code: string): Promise<void> {
    this.logger.warn(`[dev] sign-in code for ${redactContact({ channel: 'email', address: email })}: ${code}`);
    return Promise.resolve();
  }
}

/** Resend's send-email endpoint: https://resend.com/docs/api-reference/emails/send-email */
export const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

/** Longest wait for Resend. The person is looking at a spinner, and the code can be resent. */
export const RESEND_TIMEOUT_MS = 8000;

/**
 * Sends the code with Resend's HTTP API, using plain `fetch` (no SDK needed for one call). The email's wording is in
 * `otp-email.ts`. Resend answers 200 `{ id }`, or an error `{ statusCode, name, message }` that goes to our log only.
 */
@Injectable()
export class ResendEmailSender extends EmailSender {
  private readonly apiKey: string;
  private readonly from: string;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    super();
    const apiKey = config.get('RESEND_API_KEY', { infer: true });
    if (!apiKey) throw new Error('ResendEmailSender needs RESEND_API_KEY');
    this.apiKey = apiKey;
    this.from = config.get('EMAIL_FROM', { infer: true });
  }

  async sendOtp(email: string, code: string, expiresInSec: number): Promise<void> {
    const { subject, text, html } = otpEmail(code, Math.round(expiresInSec / 60));
    const response = await fetch(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ from: this.from, to: [email], subject, text, html }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Resend answered ${response.status}: ${detail.slice(0, 300)}`);
    }
  }
}
