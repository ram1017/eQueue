import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import {
  type BookingStatusJob,
  BookingStatusJobSchema,
  type EventClosedJob,
  EventClosedJobSchema,
  type NotifyQueueOpenJob,
  NotifyQueueOpenJobSchema,
  type PersistBookingJob,
  PersistBookingJobSchema,
} from '@equeue/contracts';
import { type Env, isLocalUrl } from '../config/env.js';

/**
 * Sends background jobs to SQS for apps/worker. Locally the queues are ElasticMQ (infra/docker-compose.yml), which takes
 * any credentials; in production the AWS SDK finds the server's role credentials by itself.
 */
@Injectable()
export class JobsService implements OnApplicationShutdown {
  private readonly sqs: SQSClient;
  private readonly persistBookingUrl: string;
  private readonly bookingStatusUrl: string;
  private readonly eventClosedUrl: string;
  private readonly notifyQueueOpenUrl: string;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.persistBookingUrl = config.get('SQS_PERSIST_BOOKING_URL', { infer: true });
    this.bookingStatusUrl = config.get('SQS_BOOKING_STATUS_URL', { infer: true });
    this.eventClosedUrl = config.get('SQS_EVENT_CLOSED_URL', { infer: true });
    this.notifyQueueOpenUrl = config.get('SQS_NOTIFY_QUEUE_OPEN_URL', { infer: true });
    const local = isLocalUrl(this.persistBookingUrl);
    this.sqs = new SQSClient({
      region: config.get('AWS_REGION', { infer: true }),
      ...(local && {
        endpoint: new URL(this.persistBookingUrl).origin,
        credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
      }),
    });
  }

  /** Queue `persist-booking`. Each payload is checked against its contract before it leaves. */
  async persistBooking(job: PersistBookingJob): Promise<void> {
    await this.send(this.persistBookingUrl, PersistBookingJobSchema.parse(job));
  }

  /** Queue `booking-status`. */
  async bookingStatus(job: BookingStatusJob): Promise<void> {
    await this.send(this.bookingStatusUrl, BookingStatusJobSchema.parse(job));
  }

  /** Queue `event-closed`. */
  async eventClosed(job: EventClosedJob): Promise<void> {
    await this.send(this.eventClosedUrl, EventClosedJobSchema.parse(job));
  }

  /** Queue `notify-queue-open`. */
  async notifyQueueOpen(job: NotifyQueueOpenJob): Promise<void> {
    await this.send(this.notifyQueueOpenUrl, NotifyQueueOpenJobSchema.parse(job));
  }

  private async send(queueUrl: string, body: unknown): Promise<void> {
    await this.sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(body) }));
  }

  onApplicationShutdown(): void {
    this.sqs.destroy();
  }
}
