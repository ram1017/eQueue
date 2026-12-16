"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export type ShareActionsProps = { code: string; name: string };

/** Copy the event link, or hand it to the phone's share sheet (WhatsApp and friends). Desktop without one: copies. */
export function ShareActions({ code, name }: ShareActionsProps) {
  const [copied, setCopied] = useState(false);
  const link = () => `${window.location.origin}/e/${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: name, text: `Join the queue for ${name} with code ${code}`, url: link() });
    } catch {
      // closed the share sheet: nothing to do
    }
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <Button type="button" variant="ghost" onClick={copy} done={copied}>
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </Button>
      <Button type="button" variant="ghost" onClick={share}>
        Share
      </Button>
    </div>
  );
}
