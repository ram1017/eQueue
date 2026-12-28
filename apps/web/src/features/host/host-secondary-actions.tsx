"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { hostStepAction } from "./actions";
import type { HostSecondary } from "./view-model";

export type HostSecondaryActionsProps = { eventId: string; actions: HostSecondary[] };

/** No-show, Pause and Close event: quiet buttons under the top card. One with `confirm` (Close) asks first. */
export function HostSecondaryActions({ eventId, actions }: HostSecondaryActionsProps) {
  const [isPending, startTransition] = useTransition();
  const [running, setRunning] = useState<HostSecondary["kind"] | null>(null);
  const [asking, setAsking] = useState<HostSecondary | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(action: HostSecondary) {
    setError(null);
    setRunning(action.kind);
    startTransition(async () => {
      const result = await hostStepAction(eventId, action.kind);
      setError(result.error);
      if (!result.error) setAsking(null);
    });
  }

  if (actions.length === 0) return null;

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {actions.map((action) => (
          <Button
            key={action.kind}
            type="button"
            variant={action.kind === "close" ? "danger" : "ghost"}
            loading={isPending && running === action.kind && !action.confirm}
            disabled={isPending}
            onClick={() => (action.confirm ? (setError(null), setAsking(action)) : run(action))}
          >
            {action.label}
          </Button>
        ))}
      </div>
      {error && !asking && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {error}
        </p>
      )}
      {asking?.confirm && (
        <ResponsiveModal
          open
          onClose={() => !isPending && setAsking(null)}
          title={asking.confirm.title}
          description={asking.confirm.body}
        >
          {error && (
            <p role="alert" className="mb-4 text-sm text-alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="ghost" onClick={() => setAsking(null)} disabled={isPending} autoFocus>
              Keep it open
            </Button>
            <Button type="button" variant="danger" onClick={() => run(asking)} loading={isPending}>
              {asking.confirm.yes}
            </Button>
          </div>
        </ResponsiveModal>
      )}
    </div>
  );
}
