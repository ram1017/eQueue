import { type BookingSummary, BookingSummarySchema, LIVE_BOOKING_EVENT } from "@equeue/contracts";
import { isActiveBooking } from "@equeue/domain";
import { createLiveConnection } from "./connection";

/**
 * The booking after one live message: the message's booking when it is a valid summary of the same booking,
 * otherwise the current one (a bad message must not blank the screen). The same as the web's features/queue/live-booking.ts.
 */
export function readLiveBooking(current: BookingSummary, data: string): BookingSummary {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return current;
  }
  const parsed = BookingSummarySchema.safeParse(json);
  return parsed.success && parsed.data.id === current.id ? parsed.data : current;
}

export type LiveBookingState = {
  booking: BookingSummary;
  /** False while reconnecting: the numbers may be old. */
  connected: boolean;
};

/**
 * One booking, kept up to date by `GET /bookings/:id/live` between `open()` and `close()`. The first message of every
 * connection is the booking as it is now, so whatever was missed while closed is caught up. A finished booking ends it.
 */
export function createLiveBooking(
  initial: BookingSummary,
  openStream: (bookingId: string, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>,
) {
  let state: LiveBookingState = { booking: initial, connected: true };
  const listeners = new Set<() => void>();

  function set(next: LiveBookingState) {
    if (next.booking === state.booking && next.connected === state.connected) return;
    state = next;
    listeners.forEach((listener) => listener());
  }

  const connection = createLiveConnection({
    open: (signal) => openStream(initial.id, signal),
    onConnected: (connected) => set({ ...state, connected }),
    onMessage: ({ event, data }) => {
      if (event !== LIVE_BOOKING_EVENT) return;
      set({ ...state, booking: readLiveBooking(state.booking, data) });
      if (!isActiveBooking(state.booking.status)) connection.close();
    },
  });

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(): void {
      if (isActiveBooking(state.booking.status)) connection.open();
    },
    close: connection.close,
  };
}
