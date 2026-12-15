"use client";

import { Icon } from "@/components/ui/icons";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";

/** Slides in above everything when the connection drops. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex animate-fade-up items-center justify-center gap-2 border-b border-alert/25 bg-alert/15 px-4 py-2 text-sm font-semibold text-alert backdrop-blur motion-reduce:animate-none"
    >
      <Icon name="wifi-off" className="size-4" />
      You are offline. Showing what loaded last.
    </div>
  );
}
