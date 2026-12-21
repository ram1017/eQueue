import { Module } from '@nestjs/common';
import { QueueService } from './queue.service.js';

/** The live queue in Redis: the join script and the reads around it. Used by events, bookings and visitor routes. */
@Module({
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
