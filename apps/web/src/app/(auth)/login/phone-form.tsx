"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { sendOtp } from "@/lib/api/browser";
import { ApiRequestError } from "@/lib/api/errors";
import { authErrorMessage } from "@/lib/auth/messages";
import { currentNextPath, withNext } from "@/lib/auth/next-path";
import { cleanPhone, formatPhone, isValidPhone } from "@/lib/auth/phone";

export function PhoneForm() {
  const router = useRouter();
  const [digits, setDigits] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const valid = isValidPhone(digits);
  const showError = touched && digits.length > 0 && !valid;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setSending(true);
    setFailure(null);
    try {
      await sendOtp(digits);
    } catch (error) {
      // A code sent less than 30 s ago is still valid: carry on to the code screen.
      if (!(error instanceof ApiRequestError && error.code === "RESEND_TOO_SOON")) {
        setFailure(authErrorMessage(error));
        setSending(false);
        return;
      }
    }
    router.push(withNext(`/verify?phone=${digits}`, currentNextPath()));
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="phone" className="mb-2 block text-sm font-medium text-muted">
          Phone number
        </label>
        <div
          className={`flex min-h-14 items-center gap-3 rounded-2xl border bg-bg/60 px-4 transition duration-200
            focus-within:border-lime focus-within:ring-4 focus-within:ring-lime/15 motion-reduce:transition-none
            ${showError ? "border-alert/70" : "border-line"}`}
        >
          <span className="font-mono text-muted">+91</span>
          <span aria-hidden className="h-6 w-px bg-line" />
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            autoFocus
            value={formatPhone(digits)}
            onChange={(e) => {
              setDigits(cleanPhone(e.target.value));
              setFailure(null);
            }}
            onBlur={() => setTouched(true)}
            aria-invalid={showError || undefined}
            aria-describedby={showError ? "phone-error" : undefined}
            className="w-full bg-transparent font-mono text-lg tracking-wide outline-none placeholder:text-muted/50"
          />
        </div>
        {showError && (
          <p id="phone-error" role="alert" className="mt-2 text-sm text-alert">
            Enter a 10-digit mobile number.
          </p>
        )}
        {failure && (
          <p role="alert" className="mt-2 text-sm text-alert">
            {failure}
          </p>
        )}
      </div>
      <Button type="submit" wide loading={sending} disabled={!valid}>
        Send OTP
      </Button>
    </form>
  );
}
