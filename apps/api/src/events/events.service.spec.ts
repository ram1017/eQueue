import type { Event } from '@equeue/db';
import { toHostEvent, toSummary } from './events.service.js';

const row: Event = {
  id: '6f1c7a52-2f4e-4a8e-9a43-3c2b8f6d1e10',
  hostId: '0b6f3f4e-8d1a-4c3b-9f5e-2a7c1d9e4b20',
  code: 'XD3T2J',
  name: 'Temple darshan',
  place: 'Main hall',
  lat: null,
  lng: null,
  startsAt: new Date('2027-01-05T09:00:00.000Z'),
  queueOpensAt: null,
  status: 'scheduled',
  minPerPerson: null,
  maxPartySize: 4,
  details: {},
  createdAt: new Date('2026-12-19T09:00:00.000Z'),
};

describe('toSummary', () => {
  it('maps the row to the contract: place is the venue, max party size the group size, no queue yet', () => {
    expect(toSummary(row)).toEqual({
      id: row.id,
      code: 'XD3T2J',
      name: 'Temple darshan',
      venue: 'Main hall',
      startsAt: '2027-01-05T09:00:00.000Z',
      status: 'scheduled',
      inQueue: 0,
      estWaitMinutes: 0,
      maxGroupSize: 4,
    });
  });

  it('includes the planned queue opening only when there is one', () => {
    expect(toSummary({ ...row, queueOpensAt: new Date('2027-01-05T08:00:00.000Z') }).queueOpensAt).toBe('2027-01-05T08:00:00.000Z');
  });
});

describe('toHostEvent', () => {
  it('leaves out what the host did not set', () => {
    const event = toHostEvent(row);
    expect(event).not.toHaveProperty('lat');
    expect(event).not.toHaveProperty('description');
    expect(event).not.toHaveProperty('minPerPerson');
    expect(event.queue).toEqual([]);
  });

  it('adds the pin, pace and description when set', () => {
    expect(toHostEvent({ ...row, lat: 12.97, lng: 77.59, minPerPerson: 3, details: { description: 'Shoes off' } })).toMatchObject({
      lat: 12.97,
      lng: 77.59,
      minPerPerson: 3,
      description: 'Shoes off',
    });
  });
});
