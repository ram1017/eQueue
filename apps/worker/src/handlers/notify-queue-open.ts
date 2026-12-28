import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotifyQueueOpenJobSchema } from '@equeue/contracts';
import { and, asc, type DbHandle, eq, eventNotify, events, inArray, isNull, sql, users } from '@equeue/db';
import { acceptsJoins } from '@equeue/domain';
import { DB_HANDLE } from '../database.js';
import { AlertEmailSender, RESEND_BATCH_MAX } from '../email/alert-email.sender.js';
import { queueOpenEmail } from '../email/queue-open-email.js';
import { type BatchResult, describe, parseJob, type QueueRecord } from './batch.js';

/** The web app's address, for the link in the email. */
export const WEB_URL = Symbol('WEB_URL');

/** Pause between batches of 100: Resend's default limit is 2 requests per second. */
export const BATCH_PAUSE_MS = 600;

/**
 * Queue `notify-queue-open`: the host opened the queue; everyone who tapped Notify me gets one email. Rows are taken
 * 100 at a time and marked `notified_at` once sent, so a retry (or a repeated job) continues where it stopped and
 * emails nobody twice. A batch that was sent but not marked is sent again with the same idempotency key, which Resend
 * ignores. People without an email are marked too, with nothing sent. Rows stay until the person joins or the event
 * closes (other jobs delete them).
 */
@Injectable()
export class NotifyQueueOpenHandler {
  private readonly logger = new Logger(NotifyQueueOpenHandler.name);

  constructor(
    @Inject(DB_HANDLE) private readonly dbHandle: DbHandle,
    @Inject(AlertEmailSender) private readonly sender: AlertEmailSender,
    @Inject(WEB_URL) private readonly webUrl: string,
  ) {}

  async handle(records: QueueRecord[]): Promise<BatchResult> {
    const failedIds: string[] = [];
    for (const record of records) {
      const job = parseJob(record.body, NotifyQueueOpenJobSchema);
      if (!job) {
        this.logger.error(`notify-queue-open: message ${record.id} is not a valid job`);
        failedIds.push(record.id);
        continue;
      }
      try {
        await this.notifyAll(job.eventId);
      } catch (error) {
        this.logger.warn(`notify-queue-open: event ${job.eventId} not finished (${describe(error)}); will retry`);
        failedIds.push(record.id);
      }
    }
    return { failedIds };
  }

  private async notifyAll(eventId: string): Promise<void> {
    const db = this.dbHandle.db;
    const [event] = await db
      .select({ name: events.name, place: events.place, code: events.code, status: events.status })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);
    // Closed (or gone) before the emails went out: "it is open" would be wrong now.
    if (!event || !acceptsJoins(event.status)) return;

    for (let first = true; ; first = false) {
      if (!first) await new Promise((resolve) => setTimeout(resolve, BATCH_PAUSE_MS));
      const rows = await db
        .select({ userId: eventNotify.userId, email: sql<string | null>`coalesce(${users.notifyEmail}, ${users.email})` })
        .from(eventNotify)
        .innerJoin(users, eq(users.id, eventNotify.userId))
        .where(and(eq(eventNotify.eventId, eventId), isNull(eventNotify.notifiedAt)))
        .orderBy(asc(eventNotify.userId))
        .limit(RESEND_BATCH_MAX);
      if (!rows.length) return;

      const emails = rows.flatMap((row) => (row.email ? [queueOpenEmail(row.email, event, this.webUrl)] : []));
      if (emails.length) await this.sender.sendBatch(emails, idempotencyKey(eventId, rows.map((row) => row.userId)));
      await db
        .update(eventNotify)
        .set({ notifiedAt: new Date() })
        .where(and(eq(eventNotify.eventId, eventId), inArray(eventNotify.userId, rows.map((row) => row.userId))));
      if (rows.length < RESEND_BATCH_MAX) return;
    }
  }
}

/** Same people in the same event, same key: a resent batch is not delivered twice. */
function idempotencyKey(eventId: string, userIds: string[]): string {
  return `queue-open/${eventId}/${createHash('sha256').update(userIds.join(',')).digest('hex').slice(0, 32)}`;
}
