import { BookingStatusSchema } from '@equeue/contracts';
import { bookingStatus, eventStatus } from '@equeue/db';
import { EVENT_STATUSES } from '@equeue/domain';

// The Postgres enums are written out in packages/db; these tests keep them equal to the shared rules.
describe('database enums', () => {
  it('event_status matches the lifecycle in @equeue/domain', () => {
    expect(eventStatus.enumValues).toEqual([...EVENT_STATUSES]);
  });

  it('booking_status matches the contract', () => {
    expect(bookingStatus.enumValues).toEqual(BookingStatusSchema.options);
  });
});
