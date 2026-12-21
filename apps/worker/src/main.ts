import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SQSClient } from '@aws-sdk/client-sqs';
import { AppModule } from './app.module.js';
import { isLocalUrl, loadWorkerEnv } from './config.js';
import type { BatchResult, QueueRecord } from './handlers/batch.js';
import { BookingStatusHandler } from './handlers/booking-status.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';
import { pollOnce } from './sqs/poller.js';

/** Local runner: reads every queue (ElasticMQ from infra/docker-compose.yml) until stopped, one loop per queue. */
async function bootstrap() {
  const env = loadWorkerEnv();
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  const local = isLocalUrl(env.SQS_PERSIST_BOOKING_URL);
  const sqs = new SQSClient({
    region: env.AWS_REGION,
    ...(local && { endpoint: new URL(env.SQS_PERSIST_BOOKING_URL).origin, credentials: { accessKeyId: 'local', secretAccessKey: 'local' } }),
  });
  const persist = app.get(PersistBookingHandler);
  const status = app.get(BookingStatusHandler);
  const queues: { url: string; handle: (records: QueueRecord[]) => Promise<BatchResult> }[] = [
    { url: env.SQS_PERSIST_BOOKING_URL, handle: (records) => persist.handle(records) },
    { url: env.SQS_BOOKING_STATUS_URL, handle: (records) => status.handle(records) },
  ];
  const logger = new Logger('Worker');
  let running = true;
  const stop = () => {
    running = false;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  await Promise.all(
    queues.map(async ({ url, handle }) => {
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
  sqs.destroy();
  await app.close();
}
await bootstrap();
