"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { removePartyAction } from "./actions";

export type RemovePartyButtonProps = { eventId: string; bookingId: string; name: string; position: number };

/** "Remove" on a queue row, with a confirmation: the person loses their place. */
export function RemovePartyButton({ eventId, bookingId, name, position }: RemovePartyButtonProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    if (!isPending) setOpen(false);
  }

  function confirm() {
    startTransition(async () => {
      const result = await removePartyAction(eventId, bookingId);
      if (result.error) setError(result.error);
      else setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        aria-label={`Remove ${name} from the queue`}
        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted ring-1 ring-line transition hover:text-alert hover:ring-alert/40 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime"
      >
        Remove
      </button>
      <ResponsiveModal
        open={open}
        onClose={close}
        title={`Remove ${name}?`}
        description={`They are #${position} in line and will lose their place. This cannot be undone.`}
      >
        {error && (
          <p role="alert" className="mb-4 text-sm text-alert">
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="ghost" onClick={close} disabled={isPending} autoFocus>
            Keep
          </Button>
          <Button type="button" variant="danger" onClick={confirm} loading={isPending}>
            Remove
          </Button>
        </div>
      </ResponsiveModal>
    </>
  );
}
