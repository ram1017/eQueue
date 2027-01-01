import { arriveBy, type BookingLifecycleStatus, etaMinutes } from '@equeue/domain';
import type { LiveState } from './queue.service.js';

/** The parts of a booking that change while it waits. */
export interface LiveNumbers {
  status: BookingLifecycleStatus;
  /** People ahead: every member of each waiting party, plus the party being served. */
  ahead: number | null;
  etaMinutes: number | null;
  arriveBy: string | null;
}

/**
 * One booking's numbers from its event's line. Called: your turn now. Waiting: the people ahead, and a wait only while
 * the event is live (before the host starts, nobody is being served, so no clock runs). After Redis lost the line, the
 * people count is unknown until the reconcile job sets it again: then the rank stands in, without a wait. Neither: the booking is not in
 * the line any more, so `status` (from its Redis record or Postgres) says what happened, and there are no numbers.
 */
export function liveNumbers(state: LiveState, bookingId: string, status: BookingLifecycleStatus, nowMs: number): LiveNumbers {
  const live = state.eventStatus === 'live';
  if (state.serving?.bookingId === bookingId) {
    const eta = live ? 0 : null;
    return { status: 'called', ahead: 0, etaMinutes: eta, arriveBy: arriveBy(nowMs, eta) };
  }
  const place = state.places.get(bookingId);
  if (place) {
    const eta = live && place.peopleAhead !== null ? etaMinutes(place.peopleAhead, state.minPerPerson) : null;
    return { status: 'waiting', ahead: place.peopleAhead ?? place.rank, etaMinutes: eta, arriveBy: arriveBy(nowMs, eta) };
  }
  return { status, ahead: null, etaMinutes: null, arriveBy: null };
}
