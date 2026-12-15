"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import type { TrackerState } from "@/types";
import { leaveQueueAction } from "./actions";
import { leaveCopy } from "./view-model";

export type LeaveQueueButtonProps = { bookingId: string; state: TrackerState };

/** "Leave queue" and its confirmation. Nothing happens until the person confirms. */
export function LeaveQueueButton({ bookingId, state }: LeaveQueueButtonProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [isPending, startTransition] = useTransition();
  const copy = leaveCopy(state);

  function close() {
    // Do not let the dialog vanish while the request is running.
    if (!isPending) setOpen(false);
  }

  function confirm() {
    setError(false);
    startTransition(async () => {
      try {
        await leaveQueueAction(bookingId);
      } catch {
        setError(true);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setError(false);
          setOpen(true);
        }}
        className="w-full sm:w-auto"
      >
        Leave queue
      </Button>

      <ResponsiveModal open={open} onClose={close} title={copy.title} description={copy.body}>
        {error && (
          <p role="alert" className="mb-4 text-sm text-alert">
            Could not leave the queue. Check your connection and try again.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="ghost" onClick={close} disabled={isPending} autoFocus>
            Stay
          </Button>
          <Button type="button" variant="danger" onClick={confirm} loading={isPending}>
            {copy.confirm}
          </Button>
        </div>
      </ResponsiveModal>
    </>
  );
}
