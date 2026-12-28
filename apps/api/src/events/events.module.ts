import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { EventCacheService } from './event-cache.service.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

/**
 * The host's side of events (F2), with live queue numbers (F3). Exports the service (for the console and the live feed)
 * and the event cache (for the visitor routes).
 */
@Module({
  imports: [QueueModule],
  controllers: [EventsController],
  providers: [EventsService, EventCacheService],
  exports: [EventsService, EventCacheService],
})
export class EventsModule {}
