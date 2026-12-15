"use client";

import { EVENT_CODE_LENGTH, isEventCode, normalizeEventCode } from "@equeue/domain";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";

/**
 * "Join a queue": type the host's code, or (soon) scan the QR.
 * Lays out by its own width: stacked in the desktop side rail and on phones, one row when it spans a tablet.
 */
export function JoinCard() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [isPending, startTransition] = useTransition();
  const complete = isEventCode(code);
  const missing = EVENT_CODE_LENGTH - code.length;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!complete) return;
    // TODO(F3): /e/[code] is the event page; it checks the code against the API.
    startTransition(() => router.push(`/e/${code}`));
  }

  return (
    <div className="@container relative isolate overflow-hidden rounded-3xl border border-lime/25 bg-gradient-to-br from-surface to-panel p-5 shadow-xl shadow-black/30 sm:p-6">
      <div
        aria-hidden
        className="absolute -top-16 -right-16 -z-10 size-52 animate-float rounded-full bg-lime/20 blur-3xl motion-reduce:animate-none"
      />
      <div className="flex flex-col gap-5 @xl:flex-row @xl:items-center @xl:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight">Join a queue</h2>
          <p className="mt-1 text-sm text-balance text-muted">Enter the event code or scan the QR.</p>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-3 @xl:w-[28rem] @xl:flex-row @xl:items-start">
          <div className="@xl:w-44">
            <label htmlFor="event-code" className="sr-only">
              Event code
            </label>
            <input
              id="event-code"
              name="code"
              value={code}
              onChange={(e) => setCode(normalizeEventCode(e.target.value))}
              placeholder="XD3T2J"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-describedby="event-code-hint"
              className="h-14 w-full rounded-2xl border border-line bg-bg/60 pl-[0.3em] text-center font-mono text-2xl tracking-[0.3em] text-text uppercase outline-none transition duration-200
                placeholder:text-muted/40 focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none"
            />
            <p id="event-code-hint" aria-live="polite" className="mt-1.5 min-h-4 text-center text-xs text-muted">
              {code.length > 0 && !complete ? `${missing} more to go` : ""}
            </p>
          </div>

          <div className="flex gap-2 @xl:mt-0">
            <Button type="submit" disabled={!complete} loading={isPending} className="flex-1 @xl:flex-none">
              Join
            </Button>
            {/* TODO(F3): QR scanning arrives with booking. */}
            <Button type="button" variant="ghost" disabled title="QR scanning is coming soon" className="px-4">
              <Icon name="scan" className="size-5" />
              Scan QR
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
