import { Logger } from '@nestjs/common';

/** One email to send. */
export interface AlertEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Sends alert emails, many at once. Throws when they were not accepted; the job is then retried. */
export abstract class AlertEmailSender {
  /** `idempotencyKey`: the same key sent again (a retry) sends nothing a second time. */
  abstract sendBatch(emails: AlertEmail[], idempotencyKey: string): Promise<void>;
}

/** Development only (no RESEND_API_KEY): prints who would get what. */
export class ConsoleAlertEmailSender extends AlertEmailSender {
  private readonly logger = new Logger('Email');

  sendBatch(emails: AlertEmail[]): Promise<void> {
    for (const email of emails) this.logger.warn(`[dev] email to ${email.to}: ${email.subject}`);
    return Promise.resolve();
  }
}

/** Resend's batch endpoint (up to 100 emails a call): https://resend.com/docs/api-reference/emails/send-batch-emails */
export const RESEND_BATCH_URL = 'https://api.resend.com/emails/batch';
export const RESEND_BATCH_MAX = 100;
const RESEND_TIMEOUT_MS = 15_000;

/** Sends with Resend's HTTP API and plain `fetch`, like the API's sign-in codes. */
export class ResendAlertEmailSender extends AlertEmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {
    super();
  }

  async sendBatch(emails: AlertEmail[], idempotencyKey: string): Promise<void> {
    const response = await fetch(RESEND_BATCH_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(emails.map((email) => ({ from: this.from, ...email, to: [email.to] }))),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Resend answered ${response.status}: ${detail.slice(0, 300)}`);
    }
  }
}
