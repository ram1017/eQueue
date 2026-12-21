import { Controller, Inject, type MessageEvent, Sse, UseGuards } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import type { Event } from '@equeue/db';
import type { BookingRecord } from '../bookings/bookings.service.js';
import { LiveService } from './live.service.js';
import { OwnBooking, OwnBookingGuard } from './own-booking.guard.js';

/** The tracker's live updates (F4), as Server-Sent Events: one long response the server keeps writing to. */
@ApiTags('bookings')
@ApiUnauthorizedResponse({ description: 'No session' })
@Controller()
export class LiveController {
  constructor(@Inject(LiveService) private readonly live: LiveService) {}

  @Sse('bookings/:id/live')
  @UseGuards(OwnBookingGuard)
  @ApiOkResponse({ description: 'text/event-stream: `booking` events (BookingSummary JSON) and a `ping` every 15 s' })
  @ApiNotFoundResponse({ description: 'BOOKING_NOT_FOUND: no such booking, or not yours (before the stream starts)' })
  stream(@OwnBooking() found: { record: BookingRecord; event: Event }): Observable<MessageEvent> {
    return this.live.watch(found.record, found.event);
  }
}
