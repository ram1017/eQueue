import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { EventCacheService } from './event-cache.service.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

/** The host's side of events (F2), with live queue numbers (F3) and Start / Next (F4). Exports the event cache for the visitor routes. */
@Module({
  imports: [QueueModule, JobsModule],
  controllers: [EventsController],
  providers: [EventsService, EventCacheService],
  exports: [EventCacheService],
})
export class EventsModule {}
