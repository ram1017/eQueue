import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { AppModule } from './app.module.js';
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

/** Lambda entry for the `persist-booking` queue. Deploy setup comes with hardening. */
export async function handler(event: SqsEvent): Promise<SqsBatchResponse> {
  context ??= NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  const persist = (await context).get(PersistBookingHandler);
  return toBatchResponse(await persist.handle(event.Records.map((record) => ({ id: record.messageId, body: record.body }))));
}

export function toBatchResponse(result: { failedIds: string[] }): SqsBatchResponse {
  return { batchItemFailures: result.failedIds.map((itemIdentifier) => ({ itemIdentifier })) };
}
