import { arriveBy, type BookingLifecycleStatus, etaMinutes, peopleAhead } from '@equeue/domain';
import type { LiveState } from './queue.service.js';

/** The parts of a booking that change while it waits. */
export interface LiveNumbers {
  status: BookingLifecycleStatus;
  /** Parties ahead in line (the party being served is not "in line"). */
  ahead: number | null;
  etaMinutes: number | null;
  arriveBy: string | null;
}

/**
 * One booking's numbers from its event's line. Called: your turn now. Waiting: your rank, and a wait only while the
 * event is live (before the host starts, nobody is being served, so no clock runs). Neither: the booking is not in
 * the line any more, so `status` (from its Redis record or Postgres) says what happened, and there are no numbers.
 */
export function liveNumbers(state: LiveState, bookingId: string, status: BookingLifecycleStatus, nowMs: number): LiveNumbers {
  const live = state.eventStatus === 'live';
  if (state.serving?.bookingId === bookingId) {
    const eta = live ? 0 : null;
    return { status: 'called', ahead: 0, etaMinutes: eta, arriveBy: arriveBy(nowMs, eta) };
  }
  const index = state.waiting.findIndex((party) => party.bookingId === bookingId);
  if (index >= 0) {
    const people = peopleAhead({
      servingPartySize: state.serving?.partySize ?? null,
      partySizesBefore: state.waiting.slice(0, index).map((party) => party.partySize),
    });
    const eta = live ? etaMinutes(people, state.minPerPerson) : null;
    return { status: 'waiting', ahead: index, etaMinutes: eta, arriveBy: arriveBy(nowMs, eta) };
  }
  return { status, ahead: null, etaMinutes: null, arriveBy: null };
}
