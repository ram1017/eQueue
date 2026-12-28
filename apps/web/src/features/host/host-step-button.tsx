"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useFlash } from "@/lib/ui/use-flash";
import { hostStepAction } from "./actions";
import type { HostPrimaryAction } from "./view-model";

export type HostStepButtonProps = { eventId: string; kind: HostPrimaryAction; label: string };

/** Said for a moment after a step worked, before the next step's button takes over. */
const DONE: Record<HostPrimaryAction, string> = {
  openQueue: "Queue opened",
  start: "Event started",
  serveNext: "Next called",
  resume: "Resumed",
};

/**
 * The top card's one button: progress while it works, then "✓ Queue opened" (etc.) for a moment.
 * The page re-renders with the new status meanwhile, so the next step (e.g. Start event) appears right after.
 */
export function HostStepButton({ eventId, kind, label }: HostStepButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, flashDone] = useFlash<string>();

  return (
    <div className="w-full sm:w-auto">
      <Button
        type="button"
        wide
        className="sm:w-auto sm:min-w-44"
        loading={isPending}
        done={Boolean(done)}
        disabled={Boolean(done)}
        onClick={() =>
          startTransition(async () => {
            const result = await hostStepAction(eventId, kind);
            setError(result.error);
            if (!result.error) flashDone(DONE[kind]);
          })
        }
      >
        <span aria-live="polite">{done ?? label}</span>
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
