"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setNotifyAction } from "./actions";

export type NotifyButtonProps = { eventId: string; code: string; on: boolean };

/**
 * "Notify me when the queue opens": a bookmark for a saved event. It also lists the event under Activity.
 * TODO(notifications): the actual push or SMS when the host opens the queue.
 */
export function NotifyButton({ eventId, code, on }: NotifyButtonProps) {
  const [optimistic, setOptimistic] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      setOptimistic(!optimistic);
      setError((await setNotifyAction(eventId, code, !optimistic)).error);
    });
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        wide
        variant={optimistic ? "ghost" : "lime"}
        onClick={toggle}
        loading={isPending}
        done={optimistic && !isPending}
        aria-pressed={optimistic}
      >
        {optimistic ? "We'll notify you" : "Notify me when it opens"}
      </Button>
      <p className="text-center text-xs text-muted" aria-live="polite">
        {optimistic ? "Tap again to stop. You can also find it under Activity." : "You can join once the host opens the queue."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
