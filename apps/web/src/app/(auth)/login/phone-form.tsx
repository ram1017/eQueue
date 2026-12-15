"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cleanPhone, formatPhone, isValidPhone } from "@/lib/auth/phone";

export function PhoneForm() {
  const router = useRouter();
  const [digits, setDigits] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const valid = isValidPhone(digits);
  const showError = touched && digits.length > 0 && !valid;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setSending(true);
    // TODO(F1): POST /auth/otp/send via src/lib/api.ts. UI only for now.
    router.push(`/verify?phone=${digits}`);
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
            onChange={(e) => setDigits(cleanPhone(e.target.value))}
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
      </div>
      <Button type="submit" wide loading={sending} disabled={!valid}>
        Send OTP
      </Button>
    </form>
  );
}
