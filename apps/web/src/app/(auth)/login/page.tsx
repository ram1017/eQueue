import type { Metadata } from "next";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h2 className="font-display text-3xl font-semibold tracking-tight">Welcome</h2>
      <p className="mt-1 text-muted">Sign in with your phone or email. No password.</p>
      <ContactForm />
      <p className="mt-6 text-xs text-muted">
        By continuing you accept the Terms and Privacy policy.
      </p>
    </>
  );
}
