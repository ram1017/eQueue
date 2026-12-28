"use client";

import { UpdateNotifyEmailRequestSchema } from "@equeue/contracts";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { updateNotifyEmail } from "@/lib/api/browser";
import { authErrorMessage } from "@/lib/auth/messages";

/** Where "the queue is open" emails go. Shown as text with Change; editing swaps in a small form. */
export function NotifyEmailEditor({ email }: { email: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(email ?? "");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const parsed = UpdateNotifyEmailRequestSchema.safeParse({ email: draft.trim() });
    if (!parsed.success) {
      setFailure("Enter a valid email address.");
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      await updateNotifyEmail(parsed.data.email);
      setEditing(false);
      router.refresh();
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Alert email</p>
          <p className="truncate">{email ?? "Not set: add one to be told when a queue opens"}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(email ?? "");
            setFailure(null);
            setEditing(true);
          }}
          className="min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-lime underline-offset-4 hover:underline
            focus-visible:outline-2 focus-visible:outline-lime"
        >
          {email ? "Change" : "Add"}
          <span className="sr-only"> alert email</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} noValidate className="space-y-3">
      <label htmlFor="alert-email" className="block text-sm font-medium text-muted">
        Alert email
      </label>
      <input
        id="alert-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoFocus
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setFailure(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
        }}
        aria-invalid={failure !== null || undefined}
        aria-describedby={failure ? "alert-email-error" : undefined}
        className={`min-h-12 w-full rounded-2xl border bg-bg/60 px-4 text-lg outline-none transition duration-200
          focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none
          ${failure ? "border-alert/70" : "border-line"}`}
      />
      {failure && (
        <p id="alert-email-error" role="alert" className="text-sm text-alert">
          {failure}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={saving} disabled={draft.trim().length === 0} className="flex-1">
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
