import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service.js';

/** Background jobs for apps/worker, sent through SQS. */
@Module({
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
