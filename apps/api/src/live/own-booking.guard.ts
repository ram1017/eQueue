import { type CanActivate, createParamDecorator, type ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { IdSchema } from '@equeue/contracts';
import type { Event, User } from '@equeue/db';
import { type BookingRecord, BookingsService } from '../bookings/bookings.service.js';
import { apiError } from '../common/api-error.js';

interface FoundBooking {
  record: BookingRecord;
  event: Event;
}

type RequestWithBooking = { user?: User; params: Record<string, string>; ownBooking?: FoundBooking };

/**
 * Finds the `:id` booking of the signed-in person, or answers 404. A guard, not the handler: guards run before any
 * interceptor, and once an interceptor wraps an `@Sse()` handler, Nest sends the 200 headers before an async handler
 * can fail. The booking is kept on the request for `@OwnBooking()`.
 */
@Injectable()
export class OwnBookingGuard implements CanActivate {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithBooking>();
    const id = IdSchema.safeParse(request.params.id);
    if (!request.user || !id.success) throw apiError(HttpStatus.NOT_FOUND, 'BOOKING_NOT_FOUND', 'No such booking.');
    request.ownBooking = await this.bookings.find(request.user.id, id.data);
    return true;
  }
}

/** The booking `OwnBookingGuard` found. */
export const OwnBooking = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<RequestWithBooking>().ownBooking!,
);
