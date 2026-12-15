"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { useCountdown } from "@/lib/hooks/use-countdown";

const RESEND_SECONDS = 30;

export function OtpForm({ phone }: { phone: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const { seconds, restart } = useCountdown(RESEND_SECONDS);
  const complete = code.length === 6;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setVerifying(true);
    // TODO(F1): POST /auth/otp/verify { phone, code }, then store the session. UI only for now.
    void phone;
    router.push("/");
  }

  function resend() {
    // TODO(F1): POST /auth/otp/send again.
    setCode("");
    restart();
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <OtpInput label="6-digit code" value={code} onChange={setCode} autoFocus />

      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted" aria-live="polite">
        {seconds > 0 ? (
          <span>
            Resend in <span className="font-mono text-text">0:{String(seconds).padStart(2, "0")}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={resend}
            className="min-h-11 font-semibold text-lime underline-offset-4 hover:underline"
          >
            Resend code
          </button>
        )}
        <span aria-hidden>·</span>
        <Link href="/login" className="min-h-11 content-center hover:text-text">
          Change number
        </Link>
      </p>

      <Button type="submit" wide loading={verifying} disabled={!complete}>
        Verify and continue
      </Button>
    </form>
  );
}
