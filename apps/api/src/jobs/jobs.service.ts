import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { type PersistBookingJob, PersistBookingJobSchema } from '@equeue/contracts';
import { type Env, isLocalUrl } from '../config/env.js';

/**
 * Sends background jobs to SQS for apps/worker. Locally the queue is ElasticMQ (infra/docker-compose.yml), which takes
 * any credentials; in production the AWS SDK finds the server's role credentials by itself.
 */
@Injectable()
export class JobsService implements OnApplicationShutdown {
  private readonly sqs: SQSClient;
  private readonly persistBookingUrl: string;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.persistBookingUrl = config.get('SQS_PERSIST_BOOKING_URL', { infer: true });
    const local = isLocalUrl(this.persistBookingUrl);
    this.sqs = new SQSClient({
      region: config.get('AWS_REGION', { infer: true }),
      ...(local && {
        endpoint: new URL(this.persistBookingUrl).origin,
        credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
      }),
    });
  }

  /** Queue `persist-booking`. The payload is checked against the contract before it leaves. */
  async persistBooking(job: PersistBookingJob): Promise<void> {
    await this.sqs.send(
      new SendMessageCommand({ QueueUrl: this.persistBookingUrl, MessageBody: JSON.stringify(PersistBookingJobSchema.parse(job)) }),
    );
  }

  onApplicationShutdown(): void {
    this.sqs.destroy();
  }
}
