"use client";

import { HOST_EVENT_LIVE } from "@equeue/contracts";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { retryDelayMs } from "@/features/queue/live-booking";

/**
 * Keeps the host page live: listens to `GET /me/events/:id/live` (Server-Sent Events) and re-renders the page whenever
 * the console changes (a join, a step from another tab). The API sends at most one change per second. The first
 * message is the page as it already is, so it is skipped. Reconnects with a growing wait; the stream ends by itself
 * once the event is closed.
 */
export function HostLiveRefresh({ eventId }: { eventId: string }) {
  const router = useRouter();

  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;
    // The very first message is the page as rendered. After a reconnect it may be news (changes while away).
    let skipNext = true;

    const connect = () => {
      source = new EventSource(`/api/me/events/${eventId}/live`);
      source.addEventListener(HOST_EVENT_LIVE, () => {
        attempt = 0;
        if (!skipNext) router.refresh();
        skipNext = false;
      });
      source.addEventListener("error", () => {
        source?.close();
        if (stopped) return;
        timer = setTimeout(connect, retryDelayMs(attempt++));
      });
    };

    connect();
    return () => {
      stopped = true;
      source?.close();
      clearTimeout(timer);
    };
  }, [eventId, router]);

  return null;
}
