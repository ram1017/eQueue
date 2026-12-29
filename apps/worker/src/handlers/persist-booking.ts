import { Inject, Injectable, Logger } from '@nestjs/common';
import { type PersistBookingJob, PersistBookingJobSchema } from '@equeue/contracts';
import { and, bookings, type DbHandle, eq, eventNotify, events, inArray, type NewBooking, or } from '@equeue/db';
import { DB_HANDLE } from '../database.js';
import { type BatchResult, describe, parseJob, type QueueRecord } from './batch.js';

export type { BatchResult, QueueRecord };

/**
 * Queue `persist-booking`: saves bookings the API's join script accepted. Idempotent: the row's id is the booking id the
 * API made, so a repeated delivery inserts nothing. The person's "Notify me" row for that event goes too: they joined.
 *
 * A rejoin can arrive before the update that ended their previous booking (F5/F6); the partial unique index then
 * refuses it. That record fails and is retried a little later, when the update has landed.
 *
 * A join just before the host closed the event can be saved after the `event-closed` job ran: such a booking is ended
 * as `left` right here, as that job would have done.
 */
@Injectable()
export class PersistBookingHandler {
  private readonly logger = new Logger(PersistBookingHandler.name);

  constructor(@Inject(DB_HANDLE) private readonly dbHandle: DbHandle) {}

  async handle(records: QueueRecord[]): Promise<BatchResult> {
    const failedIds: string[] = [];
    const jobs: { id: string; job: PersistBookingJob }[] = [];
    for (const record of records) {
      const job = parseJob(record.body, PersistBookingJobSchema);
      if (job) jobs.push({ id: record.id, job });
      else {
        // Will never succeed; failing it lets it reach the dead-letter queue for a person to look at.
        this.logger.error(`persist-booking: message ${record.id} is not a valid job`);
        failedIds.push(record.id);
      }
    }
    if (!jobs.length) return { failedIds };

    try {
      // The usual case: the whole batch in one statement.
      await this.save(jobs.map(({ job }) => job));
    } catch {
      // Something in the batch was refused. Save one at a time, so only the records that cannot be saved fail.
      for (const { id, job } of jobs) {
        try {
          await this.save([job]);
        } catch (error) {
          this.logger.warn(`persist-booking: booking ${job.bookingId} not saved (${describe(error)}); will retry`);
          failedIds.push(id);
        }
      }
    }
    return { failedIds };
  }

  /** Saves the bookings in one transaction. Also used by the reconcile job for a join whose job was lost. */
  async save(jobs: PersistBookingJob[]): Promise<void> {
    const rows: NewBooking[] = jobs.map((job) => ({
      id: job.bookingId,
      eventId: job.eventId,
      userId: job.userId,
      partySize: job.partySize,
      seq: job.seq,
      status: 'waiting',
      joinedAt: new Date(job.joinedAt),
    }));
    await this.dbHandle.db.transaction(async (tx) => {
      await tx.insert(bookings).values(rows).onConflictDoNothing({ target: bookings.id });
      const closed = tx.select({ id: events.id }).from(events).where(eq(events.status, 'closed'));
      await tx
        .update(bookings)
        .set({ status: 'left' })
        .where(and(inArray(bookings.id, rows.map((row) => row.id!)), eq(bookings.status, 'waiting'), inArray(bookings.eventId, closed)));
      await tx
        .delete(eventNotify)
        .where(or(...jobs.map((job) => and(eq(eventNotify.userId, job.userId), eq(eventNotify.eventId, job.eventId)))));
    });
  }
}
