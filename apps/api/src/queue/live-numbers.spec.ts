import { describe, expect, it } from 'vitest';
import { liveNumbers } from './live-numbers.js';
import type { LiveState } from './queue.service.js';

const NOW = Date.parse('2027-01-05T10:00:00.000Z');

const state: LiveState = {
  eventStatus: 'live',
  minPerPerson: 2,
  serving: { bookingId: 'b-serving', userId: 'u0', partySize: 2, calledAt: '2027-01-05T09:58:00.000Z' },
  waiting: [
    { userId: 'u1', bookingId: 'b1', partySize: 3 },
    { userId: 'u2', bookingId: 'b2', partySize: 1 },
    { userId: 'u3', bookingId: 'b3', partySize: 1 },
  ],
};

describe('liveNumbers', () => {
  it('counts the served party and every party size ahead for the wait', () => {
    // 2 being served + 3 + 1 ahead = 6 people × 2 min = 12 min; be there 5 min before.
    expect(liveNumbers(state, 'b3', 'waiting', NOW)).toEqual({
      status: 'waiting',
      ahead: 2,
      etaMinutes: 12,
      arriveBy: '2027-01-05T10:07:00.000Z',
    });
  });

  it('the first in line waits only for the party being served', () => {
    expect(liveNumbers(state, 'b1', 'waiting', NOW)).toMatchObject({ ahead: 0, etaMinutes: 4 });
  });

  it('the called party is up now, even when Postgres still says waiting', () => {
    expect(liveNumbers(state, 'b-serving', 'waiting', NOW)).toEqual({
      status: 'called',
      ahead: 0,
      etaMinutes: 0,
      arriveBy: '2027-01-05T10:00:00.000Z',
    });
  });

  it('gives a place but no wait before the host starts', () => {
    expect(liveNumbers({ ...state, eventStatus: 'open', serving: null }, 'b2', 'waiting', NOW)).toEqual({
      status: 'waiting',
      ahead: 1,
      etaMinutes: null,
      arriveBy: null,
    });
  });

  it('gives a place but no wait while the pace is unknown', () => {
    expect(liveNumbers({ ...state, minPerPerson: null }, 'b2', 'waiting', NOW)).toMatchObject({ ahead: 1, etaMinutes: null });
  });

  it('a booking out of the line keeps the status it was given and has no numbers', () => {
    expect(liveNumbers(state, 'b-gone', 'served', NOW)).toEqual({ status: 'served', ahead: null, etaMinutes: null, arriveBy: null });
  });
});
