import { describe, expect, it } from 'vitest';
import { liveNumbers } from './live-numbers.js';
import type { LiveState } from './queue.service.js';

const NOW = Date.parse('2027-01-05T10:00:00.000Z');

const state: LiveState = {
  eventStatus: 'live',
  minPerPerson: 2,
  serving: { bookingId: 'b-serving', userId: 'u0', partySize: 2, calledAt: '2027-01-05T09:58:00.000Z' },
  // Groups of different sizes: the wait must not depend on them.
  places: new Map([
    ['b1', { ahead: 0, peopleAhead: 2 }],
    ['b2', { ahead: 1, peopleAhead: 5 }],
    ['b3', { ahead: 2, peopleAhead: 6 }],
  ]),
};

describe('liveNumbers', () => {
  it('counts bookings, whatever their size: a group is served as one', () => {
    // 2 bookings ahead + the one being served = 3 × 2 min (they are 6 people); be there 5 min before.
    expect(liveNumbers(state, 'b3', 'waiting', NOW)).toEqual({
      status: 'waiting',
      ahead: 2,
      etaMinutes: 6,
      arriveBy: '2027-01-05T10:01:00.000Z',
    });
  });

  it('the first in line waits only for the party being served', () => {
    expect(liveNumbers(state, 'b1', 'waiting', NOW)).toMatchObject({ ahead: 0, etaMinutes: 2 });
  });

  it('nobody being served: only the bookings ahead count', () => {
    expect(liveNumbers({ ...state, serving: null }, 'b3', 'waiting', NOW)).toMatchObject({ ahead: 2, etaMinutes: 4 });
    expect(liveNumbers({ ...state, serving: null }, 'b1', 'waiting', NOW)).toMatchObject({ ahead: 0, etaMinutes: 0 });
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

  it('gives the wait from the place alone, also right after Redis lost the people counts', () => {
    const unknown: LiveState = { ...state, places: new Map([['b2', { ahead: 1, peopleAhead: null }]]) };
    expect(liveNumbers(unknown, 'b2', 'waiting', NOW)).toMatchObject({ ahead: 1, etaMinutes: 4 });
  });

  it('a booking out of the line keeps the status it was given and has no numbers', () => {
    expect(liveNumbers(state, 'b-gone', 'served', NOW)).toEqual({ status: 'served', ahead: null, etaMinutes: null, arriveBy: null });
  });
});
