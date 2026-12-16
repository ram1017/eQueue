"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { hostStepAction } from "./actions";
import type { HostPrimaryAction } from "./view-model";

export type HostStepButtonProps = { eventId: string; kind: HostPrimaryAction; label: string };

/** The top card's one button. The page re-renders with the new status when it succeeds. */
export function HostStepButton({ eventId, kind, label }: HostStepButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="w-full sm:w-auto">
      <Button
        type="button"
        wide
        className="sm:w-auto sm:min-w-44"
        loading={isPending}
        onClick={() =>
          startTransition(async () => {
            setError((await hostStepAction(eventId, kind)).error);
          })
        }
      >
        {label}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
