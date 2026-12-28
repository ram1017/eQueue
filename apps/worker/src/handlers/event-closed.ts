import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventClosedJobSchema } from '@equeue/contracts';
import { and, bookings, type DbHandle, eq, eventNotify, inArray } from '@equeue/db';
import { BOOKING_STATUSES, isActiveBooking } from '@equeue/domain';
import { DB_HANDLE } from '../database.js';
import { type BatchResult, describe, parseJob, type QueueRecord } from './batch.js';

const ACTIVE = BOOKING_STATUSES.filter(isActiveBooking);

/**
 * Queue `event-closed`: the host closed the event, and Redis has already emptied its line. Every booking still
 * `waiting` or `called` ends as `left`, and the event's Notify me rows go. Repeating it changes nothing more.
 * A booking saved after this job (its join came just before the close) is ended by `persist-booking` itself.
 */
@Injectable()
export class EventClosedHandler {
  private readonly logger = new Logger(EventClosedHandler.name);

  constructor(@Inject(DB_HANDLE) private readonly dbHandle: DbHandle) {}

  async handle(records: QueueRecord[]): Promise<BatchResult> {
    const failedIds: string[] = [];
    for (const record of records) {
      const job = parseJob(record.body, EventClosedJobSchema);
      if (!job) {
        this.logger.error(`event-closed: message ${record.id} is not a valid job`);
        failedIds.push(record.id);
        continue;
      }
      try {
        await this.dbHandle.db.transaction(async (tx) => {
          await tx
            .update(bookings)
            .set({ status: 'left' })
            .where(and(eq(bookings.eventId, job.eventId), inArray(bookings.status, ACTIVE)));
          await tx.delete(eventNotify).where(eq(eventNotify.eventId, job.eventId));
        });
      } catch (error) {
        this.logger.warn(`event-closed: event ${job.eventId} not updated (${describe(error)}); will retry`);
        failedIds.push(record.id);
      }
    }
    return { failedIds };
  }
}
