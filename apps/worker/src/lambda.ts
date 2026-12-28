import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { BookingStatusHandler } from './handlers/booking-status.js';
import { EventClosedHandler } from './handlers/event-closed.js';
import { NotifyQueueOpenHandler } from './handlers/notify-queue-open.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';

/** The part of Lambda's SQS event the worker reads (written out here instead of adding @types/aws-lambda). */
export interface SqsEvent {
  Records: { messageId: string; body: string }[];
}

/** Partial batch response: Lambda retries only these messages (enable ReportBatchItemFailures on the trigger). */
export interface SqsBatchResponse {
  batchItemFailures: { itemIdentifier: string }[];
}

/** Built once per Lambda container and reused across invocations, so the database pool is reused too. */
let context: Promise<INestApplicationContext> | undefined;

function app(): Promise<INestApplicationContext> {
  context ??= NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  return context;
}

const recordsOf = (event: SqsEvent) => event.Records.map((record) => ({ id: record.messageId, body: record.body }));

/** Lambda entry for the `persist-booking` queue (handler `lambda.handler`). Deploy setup comes with hardening. */
export async function handler(event: SqsEvent): Promise<SqsBatchResponse> {
  return toBatchResponse(await (await app()).get(PersistBookingHandler).handle(recordsOf(event)));
}

/** Lambda entry for the `booking-status` queue (handler `lambda.bookingStatusHandler`). */
export async function bookingStatusHandler(event: SqsEvent): Promise<SqsBatchResponse> {
  return toBatchResponse(await (await app()).get(BookingStatusHandler).handle(recordsOf(event)));
}

/** Lambda entry for the `event-closed` queue (handler `lambda.eventClosedHandler`). */
export async function eventClosedHandler(event: SqsEvent): Promise<SqsBatchResponse> {
  return toBatchResponse(await (await app()).get(EventClosedHandler).handle(recordsOf(event)));
}

/** Lambda entry for the `notify-queue-open` queue (handler `lambda.notifyQueueOpenHandler`; allow a long timeout). */
export async function notifyQueueOpenHandler(event: SqsEvent): Promise<SqsBatchResponse> {
  return toBatchResponse(await (await app()).get(NotifyQueueOpenHandler).handle(recordsOf(event)));
}

export function toBatchResponse(result: { failedIds: string[] }): SqsBatchResponse {
  return { batchItemFailures: result.failedIds.map((itemIdentifier) => ({ itemIdentifier })) };
}
