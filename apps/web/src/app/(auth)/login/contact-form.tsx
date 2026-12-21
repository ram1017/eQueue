"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { sendOtp } from "@/lib/api/browser";
import { ApiRequestError } from "@/lib/api/errors";
import { contactHint, contactParam, parseContact } from "@/lib/auth/contact";
import { authErrorMessage } from "@/lib/auth/messages";
import { currentNextPath, withNext } from "@/lib/auth/next-path";

/** One field: a mobile number gets an SMS, an email address gets an email (an @ decides). */
export function ContactForm() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const contact = parseContact(input);

  // Next keeps this screen alive (hidden) after it navigates to the code screen. Reset the button when it is hidden,
  // so coming back (Back, or "use a different number") shows a working button, not one still spinning.
  useEffect(() => () => setSending(false), []);
  const showError = touched && input.trim().length > 0 && !contact;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!contact) return;
    const param = contactParam(contact);
    setSending(true);
    setFailure(null);
    try {
      await sendOtp(param);
    } catch (error) {
      // A code sent less than 30 s ago is still valid: carry on to the code screen.
      if (!(error instanceof ApiRequestError && error.code === "RESEND_TOO_SOON")) {
        setFailure(authErrorMessage(error));
        setSending(false);
        return;
      }
    }
    router.push(withNext(`/verify?contact=${encodeURIComponent(param)}`, currentNextPath()));
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4">
      <div>
        <div
          className={`flex min-h-14 items-center gap-3 rounded-2xl border bg-bg/60 px-4 transition duration-200
            focus-within:border-lime focus-within:ring-4 focus-within:ring-lime/15 motion-reduce:transition-none
            ${showError ? "border-alert/70" : "border-line"}`}
        >
          {contact?.channel === "phone" && (
            <>
              <span className="font-mono text-muted">+91</span>
              <span aria-hidden className="h-6 w-px bg-line" />
            </>
          )}
          <input
            id="contact"
            name="contact"
            type="text"
            // The email keyboard has both @ and a number row, so either kind can be typed without switching.
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Mobile number or email"
            autoFocus
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setFailure(null);
            }}
            onBlur={() => setTouched(true)}
            aria-invalid={showError || undefined}
            aria-describedby={showError ? "contact-error" : undefined}
            className="w-full bg-transparent text-lg outline-none placeholder:text-base placeholder:text-muted/50"
          />
        </div>
        {showError && (
          <p id="contact-error" role="alert" className="mt-2 text-sm text-alert">
            {contactHint(input)}
          </p>
        )}
        {failure && (
          <p role="alert" className="mt-2 text-sm text-alert">
            {failure}
          </p>
        )}
      </div>
      <Button type="submit" wide loading={sending} disabled={!contact}>
        {contact?.channel === "email" ? "Send code" : "Send OTP"}
      </Button>
    </form>
  );
}
