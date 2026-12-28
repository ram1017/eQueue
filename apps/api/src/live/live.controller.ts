import { Controller, Inject, type MessageEvent, Param, Sse, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import type { Event, User } from '@equeue/db';
import type { BookingRecord } from '../bookings/bookings.service.js';
import { LiveService } from './live.service.js';
import { OwnBooking, OwnBookingGuard } from './own-booking.guard.js';
import { OwnEventGuard } from './own-event.guard.js';

/**
 * Live updates for the tracker (F4) and the host console (F5), as Server-Sent Events: one long response the server keeps
 * writing to.
 */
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

  @Sse('me/events/:id/live')
  @UseGuards(OwnEventGuard)
  @ApiOkResponse({ description: 'text/event-stream: `event` events (HostEvent JSON) and a `ping` every 15 s; ends when closed' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours (before the stream starts)' })
  hostStream(@CurrentUser() user: User, @Param('id') id: string): Observable<MessageEvent> {
    return this.live.watchHost(user.id, id);
  }
}
