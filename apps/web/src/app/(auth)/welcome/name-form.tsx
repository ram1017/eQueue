"use client";

import { USER_NAME_MAX } from "@equeue/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { updateMyName } from "@/lib/api/browser";
import { authErrorMessage } from "@/lib/auth/messages";
import { currentNextPath } from "@/lib/auth/next-path";

export function NameForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const valid = name.trim().length > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setFailure(null);
    try {
      await updateMyName(name.trim());
      router.replace(currentNextPath());
      router.refresh();
    } catch (error) {
      setFailure(authErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="name" className="mb-2 block text-sm font-medium text-muted">
          Your name
        </label>
        <input
          id="name"
          name="name"
          autoComplete="given-name"
          autoFocus
          maxLength={USER_NAME_MAX}
          placeholder="Asha"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFailure(null);
          }}
          aria-invalid={failure !== null || undefined}
          aria-describedby={failure ? "name-error" : undefined}
          className={`min-h-14 w-full rounded-2xl border bg-bg/60 px-4 text-lg outline-none transition duration-200
            placeholder:text-muted/50 focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none
            ${failure ? "border-alert/70" : "border-line"}`}
        />
        {failure && (
          <p id="name-error" role="alert" className="mt-2 text-sm text-alert">
            {failure}
          </p>
        )}
      </div>
      <Button type="submit" wide loading={saving} disabled={!valid}>
        Continue
      </Button>
    </form>
  );
}
