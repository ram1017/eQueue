"use client";

import { USER_NAME_MAX } from "@equeue/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { updateMyName } from "@/lib/api/browser";
import { authErrorMessage } from "@/lib/auth/messages";

/** The name hosts see in their queue. Shown as text with an Edit button; editing swaps in a small form. */
export function NameEditor({ name }: { name: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name ?? "");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const valid = draft.trim().length > 0;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setFailure(null);
    try {
      await updateMyName(draft.trim());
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
      <div className="flex items-center justify-center gap-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{name ?? "Add your name"}</h1>
        <button
          type="button"
          onClick={() => {
            setDraft(name ?? "");
            setEditing(true);
          }}
          className="min-h-11 rounded-full px-3 text-sm font-semibold text-lime underline-offset-4 hover:underline
            focus-visible:outline-2 focus-visible:outline-lime"
        >
          {name ? "Edit" : "Add"}
          <span className="sr-only"> your name</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} noValidate className="mx-auto w-full max-w-sm space-y-3 text-left">
      <label htmlFor="profile-name" className="block text-sm font-medium text-muted">
        Your name
      </label>
      <input
        id="profile-name"
        autoComplete="name"
        autoFocus
        maxLength={USER_NAME_MAX}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setFailure(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
        }}
        aria-invalid={failure !== null || undefined}
        aria-describedby={failure ? "profile-name-error" : undefined}
        className={`min-h-12 w-full rounded-2xl border bg-bg/60 px-4 text-lg outline-none transition duration-200
          focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none
          ${failure ? "border-alert/70" : "border-line"}`}
      />
      {failure && (
        <p id="profile-name-error" role="alert" className="text-sm text-alert">
          {failure}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={saving} disabled={!valid} className="flex-1">
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
