import type { Metadata } from "next";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Your name" };

/** First sign-in only: the account exists but has no name yet (Me.name is null). */
export default function WelcomePage() {
  return (
    <>
      <h2 className="font-display text-3xl font-semibold tracking-tight">What should we call you?</h2>
      <p className="mt-1 text-muted">Hosts see this name when you are in their queue.</p>
      <NameForm />
    </>
  );
}
