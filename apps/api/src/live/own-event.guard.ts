import { type CanActivate, type ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { IdSchema } from '@equeue/contracts';
import type { User } from '@equeue/db';
import { apiError } from '../common/api-error.js';
import { EventsService } from '../events/events.service.js';

/**
 * Lets only the event's host open its live console, answering 404 otherwise: a guard runs before the interceptors,
 * so the 404 is sent before Nest commits the stream's 200 headers (see OwnBookingGuard).
 */
@Injectable()
export class OwnEventGuard implements CanActivate {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: User; params: Record<string, string> }>();
    const id = IdSchema.safeParse(request.params.id);
    if (!request.user || !id.success) throw apiError(HttpStatus.NOT_FOUND, 'EVENT_NOT_FOUND', 'No such event.');
    await this.events.findOwned(request.user.id, id.data);
    return true;
  }
}
