"use client";

import { type BookingSummary, LIVE_BOOKING_EVENT } from "@equeue/contracts";
import { isActiveBooking } from "@equeue/domain";
import { useEffect, useRef, useState } from "react";
import { readLiveBooking, retryDelayMs } from "@/features/queue/live-booking";

/**
 * The booking, kept up to date by the API's live stream (`GET /bookings/:id/live`, Server-Sent Events) while it is
 * active. Starts from the server-rendered booking. On a dropped connection it reconnects with a growing wait; the first
 * message after reconnecting is the booking as it is now, so nothing missed meanwhile stays wrong. A finished booking
 * closes the stream. `connected` is false while reconnecting.
 */
export function useLiveBooking(initial: BookingSummary): { booking: BookingSummary; connected: boolean } {
  const [booking, setBooking] = useState(initial);
  const [connected, setConnected] = useState(true);
  const current = useRef(initial);
  const active = isActiveBooking(initial.status);

  useEffect(() => {
    if (!active) return;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;

    const stop = () => {
      stopped = true;
      source?.close();
      clearTimeout(timer);
    };

    const connect = () => {
      source = new EventSource(`/api/bookings/${initial.id}/live`);
      source.addEventListener(LIVE_BOOKING_EVENT, (event) => {
        attempt = 0;
        setConnected(true);
        const next = readLiveBooking(current.current, (event as MessageEvent<string>).data);
        current.current = next;
        setBooking(next);
        if (!isActiveBooking(next.status)) stop();
      });
      // EventSource retries by itself at a fixed pace; close it and retry with a growing wait instead.
      source.addEventListener("error", () => {
        source?.close();
        if (stopped) return;
        setConnected(false);
        timer = setTimeout(connect, retryDelayMs(attempt++));
      });
    };

    connect();
    return stop;
  }, [initial.id, active]);

  return { booking, connected };
}
