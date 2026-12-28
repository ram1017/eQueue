"use client";

import { UpdateNotifyEmailRequestSchema } from "@equeue/contracts";
import { type FormEvent, useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { notifyByEmailAction, setNotifyAction } from "./actions";

export type NotifyButtonProps = { eventId: string; code: string; on: boolean };

/**
 * "Notify me when the queue opens": we email the person when the host opens it, and list the event under Activity.
 * Someone with no email yet (a phone account) is asked for one first; it is kept for later alerts.
 */
export function NotifyButton({ eventId, code, on }: NotifyButtonProps) {
  const [optimistic, setOptimistic] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);
  const [askEmail, setAskEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      setOptimistic(!optimistic);
      const result = await setNotifyAction(eventId, code, !optimistic);
      setError(result.error);
      if (result.needsEmail) {
        setEmailError(null);
        setAskEmail(true);
      }
    });
  }

  function saveEmail(e: FormEvent) {
    e.preventDefault();
    // Check the address here first: a typo is shown at once, with no spinner that looks like saving.
    if (!UpdateNotifyEmailRequestSchema.safeParse({ email: email.trim() }).success) {
      setEmailError("Enter a valid email address.");
      return;
    }
    startTransition(async () => {
      setOptimistic(true);
      const result = await notifyByEmailAction(eventId, code, email);
      setEmailError(result.error);
      if (!result.error) setAskEmail(false);
    });
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        wide
        variant={optimistic ? "ghost" : "lime"}
        onClick={toggle}
        loading={isPending && !askEmail}
        done={optimistic && !isPending}
        aria-pressed={optimistic}
      >
        {optimistic ? "We'll email you" : "Notify me when it opens"}
      </Button>
      <p className="text-center text-xs text-muted" aria-live="polite">
        {optimistic
          ? "We'll send one email when the queue opens. Tap again to stop. You can also find it under Activity."
          : "You can join once the host opens the queue."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
      <ResponsiveModal
        open={askEmail}
        onClose={() => !isPending && setAskEmail(false)}
        title="Where should we email you?"
        description="We'll send one email when this queue opens. We keep the address for your next alerts; change it any time in your profile."
      >
        <form onSubmit={saveEmail} noValidate className="space-y-4">
          <label htmlFor="notify-email" className="block text-sm font-medium text-muted">
            Email
          </label>
          <input
            id="notify-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "notify-email-error" : undefined}
            className={`min-h-12 w-full rounded-2xl border bg-bg/60 px-4 text-lg outline-none transition duration-200
              focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none
              ${emailError ? "border-alert/70" : "border-line"}`}
          />
          {emailError && (
            <p id="notify-email-error" role="alert" className="text-sm text-alert">
              {emailError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="ghost" onClick={() => setAskEmail(false)} disabled={isPending}>
              Not now
            </Button>
            <Button type="submit" loading={isPending} disabled={email.trim().length === 0}>
              Notify me
            </Button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
