import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SQSClient } from '@aws-sdk/client-sqs';
import { AppModule } from './app.module.js';
import { isLocalUrl, loadWorkerEnv } from './config.js';
import type { BatchResult, QueueRecord } from './handlers/batch.js';
import { BookingStatusHandler } from './handlers/booking-status.js';
import { EventClosedHandler } from './handlers/event-closed.js';
import { NotifyQueueOpenHandler } from './handlers/notify-queue-open.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';
import { ReconcileJob } from './handlers/reconcile.js';
import { pollOnce } from './sqs/poller.js';

/**
 * Local runner: reads every queue (ElasticMQ from infra/docker-compose.yml) until stopped, one loop per queue, and runs
 * the reconcile job every RECONCILE_INTERVAL_SEC (on AWS an EventBridge schedule calls `lambda.reconcileHandler`).
 */
async function bootstrap() {
  const env = loadWorkerEnv();
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  const local = isLocalUrl(env.SQS_PERSIST_BOOKING_URL);
  const sqs = new SQSClient({
    region: env.AWS_REGION,
    ...(local && { endpoint: new URL(env.SQS_PERSIST_BOOKING_URL).origin, credentials: { accessKeyId: 'local', secretAccessKey: 'local' } }),
  });
  const queues: { url: string; handler: { handle(records: QueueRecord[]): Promise<BatchResult> } }[] = [
    { url: env.SQS_PERSIST_BOOKING_URL, handler: app.get(PersistBookingHandler) },
    { url: env.SQS_BOOKING_STATUS_URL, handler: app.get(BookingStatusHandler) },
    { url: env.SQS_EVENT_CLOSED_URL, handler: app.get(EventClosedHandler) },
    { url: env.SQS_NOTIFY_QUEUE_OPEN_URL, handler: app.get(NotifyQueueOpenHandler) },
  ];
  const logger = new Logger('Worker');
  let running = true;
  const stop = () => {
    running = false;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  const reconcile = app.get(ReconcileJob);
  const reconcileTimer = setInterval(() => {
    reconcile.run().catch((error: Error) => logger.error(`Reconcile failed: ${error.message}`));
  }, env.RECONCILE_INTERVAL_SEC * 1000);

  await Promise.all(
    queues.map(async ({ url, handler }) => {
      const handle = (records: QueueRecord[]) => handler.handle(records);
      logger.log(`Reading ${url}`);
      while (running) {
        try {
          // Long poll: waits up to 20 s for a message, so an empty queue costs one request per 20 s.
          await pollOnce(sqs, url, handle);
        } catch (error) {
          logger.error(`Polling ${url} failed: ${(error as Error).message}`);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    }),
  );
  clearInterval(reconcileTimer);
  sqs.destroy();
  await app.close();
}
await bootstrap();
