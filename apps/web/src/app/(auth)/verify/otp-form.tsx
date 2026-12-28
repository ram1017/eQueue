"use client";

import { type ContactChannel, OTP_LENGTH, OTP_RESEND_SECONDS } from "@equeue/domain";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { sendOtp, verifyOtp } from "@/lib/api/browser";
import { authErrorMessage } from "@/lib/auth/messages";
import { withNext } from "@/lib/auth/next-path";
import { useCountdown } from "@/lib/hooks/use-countdown";

/** `contact` is what `/verify?contact=` carried: the 10 digits or the email, sent back to the API as is. */
export function OtpForm({ contact, channel, next }: { contact: string; channel: ContactChannel; next: string }) {
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { seconds, restart } = useCountdown(OTP_RESEND_SECONDS);
  const complete = code.length === OTP_LENGTH;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setVerifying(true);
    setFailure(null);
    try {
      const me = await verifyOtp(contact, code);
      // First sign-in: ask for a name before anything else. A full page load (not router.replace): the new session
      // cookie then applies to every screen, and no screen kept alive from before sign-in survives. A client
      // navigation here could hang on phones and leave the spinner running. `replace`: Back skips the code screen.
      window.location.replace(me.name ? next : withNext("/welcome", next));
    } catch (error) {
      setFailure(authErrorMessage(error));
      setCode("");
      setVerifying(false);
    }
  }

  async function resend() {
    setResending(true);
    setFailure(null);
    setCode("");
    try {
      await sendOtp(contact);
      restart();
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setResending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <OtpInput
        label="6-digit code"
        value={code}
        onChange={(value) => {
          setCode(value);
          setFailure(null);
        }}
        invalid={failure !== null}
        autoFocus
      />

      {failure && (
        <p role="alert" className="text-sm text-alert">
          {failure}
        </p>
      )}

      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted" aria-live="polite">
        {seconds > 0 ? (
          <span>
            Resend in <span className="font-mono text-text">0:{String(seconds).padStart(2, "0")}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={resending}
            className="min-h-11 font-semibold text-lime underline-offset-4 hover:underline disabled:opacity-60"
          >
            {resending ? "Sending…" : "Resend code"}
          </button>
        )}
        <span aria-hidden>·</span>
        <Link href={withNext("/login", next)} className="min-h-11 content-center hover:text-text">
          {channel === "email" ? "Change email" : "Change number"}
        </Link>
      </p>

      <Button type="submit" wide loading={verifying} disabled={!complete}>
        Verify and continue
      </Button>
    </form>
  );
}
