import { Inject, Injectable, Logger } from '@nestjs/common';
import { type BookingStatusJob, BookingStatusJobSchema } from '@equeue/contracts';
import { and, bookings, type DbHandle, eq, inArray } from '@equeue/db';
import { BOOKING_STATUSES, canBecome, isActiveBooking } from '@equeue/domain';
import { DB_HANDLE } from '../database.js';
import { type BatchResult, describe, parseJob, type QueueRecord } from './batch.js';

/**
 * Queue `booking-status`: writes a status change the API already made in Redis (host pressed Next, …) to Postgres.
 *
 * Jobs can come twice or out of order, so each update only moves a booking forward (`canBecome` in @equeue/domain):
 * - the booking is already there or past it (a repeat, or a late "called" after "served"): nothing to do, success;
 * - the row is missing (its `persist-booking` job has not landed), or the step is not allowed yet ("served" before
 *   "called"): the record fails and is retried a little later, when the earlier job has landed.
 */
@Injectable()
export class BookingStatusHandler {
  private readonly logger = new Logger(BookingStatusHandler.name);

  constructor(@Inject(DB_HANDLE) private readonly dbHandle: DbHandle) {}

  async handle(records: QueueRecord[]): Promise<BatchResult> {
    const failedIds: string[] = [];
    // One conditional UPDATE per job: each has its own guard, and status changes are a few per second at most.
    for (const record of records) {
      const job = parseJob(record.body, BookingStatusJobSchema);
      if (!job) {
        this.logger.error(`booking-status: message ${record.id} is not a valid job`);
        failedIds.push(record.id);
        continue;
      }
      try {
        if (!(await this.apply(job))) failedIds.push(record.id);
      } catch (error) {
        this.logger.warn(`booking-status: booking ${job.bookingId} not updated (${describe(error)}); will retry`);
        failedIds.push(record.id);
      }
    }
    return { failedIds };
  }

  /**
   * `true` when the booking now has (or has moved past) the job's status; `false` to retry later. Also used by the
   * reconcile job for a status change whose job was lost.
   */
  async apply(job: BookingStatusJob): Promise<boolean> {
    const at = new Date(job.at);
    const from = BOOKING_STATUSES.filter((status) => canBecome(status, job.status));
    const updated = await this.dbHandle.db
      .update(bookings)
      .set({
        status: job.status,
        ...(job.status === 'called' && { calledAt: at }),
        ...(job.status === 'served' && { servedAt: at }),
      })
      .where(and(eq(bookings.id, job.bookingId), inArray(bookings.status, from)))
      .returning({ id: bookings.id });
    if (updated.length) return true;

    const [row] = await this.dbHandle.db
      .select({ status: bookings.status })
      .from(bookings)
      .where(eq(bookings.id, job.bookingId))
      .limit(1);
    if (!row) return false; // not saved yet
    // A repeat, or a late job for a booking that has finished (e.g. "called" after "served"): nothing to do.
    if (row.status === job.status || !isActiveBooking(row.status)) return true;
    return false; // an earlier step has not landed yet
  }
}
