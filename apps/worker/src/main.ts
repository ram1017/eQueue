import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SQSClient } from '@aws-sdk/client-sqs';
import { AppModule } from './app.module.js';
import { isLocalUrl, loadWorkerEnv } from './config.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';
import { pollOnce } from './sqs/poller.js';

/** Local runner: reads the persist-booking queue (ElasticMQ from infra/docker-compose.yml) until stopped. */
async function bootstrap() {
  const env = loadWorkerEnv();
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  const handler = app.get(PersistBookingHandler);
  const local = isLocalUrl(env.SQS_PERSIST_BOOKING_URL);
  const sqs = new SQSClient({
    region: env.AWS_REGION,
    ...(local && { endpoint: new URL(env.SQS_PERSIST_BOOKING_URL).origin, credentials: { accessKeyId: 'local', secretAccessKey: 'local' } }),
  });
  const logger = new Logger('Worker');
  let running = true;
  const stop = () => {
    running = false;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  logger.log(`Reading ${env.SQS_PERSIST_BOOKING_URL}`);

  while (running) {
    try {
      // Long poll: waits up to 20 s for a message, so an empty queue costs one request per 20 s.
      await pollOnce(sqs, env.SQS_PERSIST_BOOKING_URL, (records) => handler.handle(records));
    } catch (error) {
      logger.error(`Polling failed: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  sqs.destroy();
  await app.close();
}
await bootstrap();
