"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { joinQueueAction } from "./actions";

export type JoinFormProps = { eventId: string; maxGroupSize: number };

/** How many of you, then "Join queue". Opens the tracker when it works. */
export function JoinForm({ eventId, maxGroupSize }: JoinFormProps) {
  const [partySize, setPartySize] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="partySize" className="mb-2 block text-sm font-medium text-muted">
          How many of you?
        </label>
        <Stepper
          id="partySize"
          name="partySize"
          value={partySize}
          onChange={setPartySize}
          min={1}
          max={maxGroupSize}
          unit="people"
        />
      </div>
      <Button
        type="button"
        wide
        loading={isPending}
        onClick={() =>
          startTransition(async () => {
            setError((await joinQueueAction(eventId, Number.isNaN(partySize) ? 1 : partySize)).error);
          })
        }
      >
        Join queue
      </Button>
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
