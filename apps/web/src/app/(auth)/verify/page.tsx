import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { safeNextPath } from "@/lib/auth/next-path";
import { cleanPhone, isValidPhone, maskPhone } from "@/lib/auth/phone";
import { OtpForm } from "./otp-form";

export const metadata: Metadata = { title: "Verify" };

// The static shell prerenders; the part that reads ?phone= streams in (cache components).
export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <>
      <Link
        href="/login"
        className="-ml-2 mb-4 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm text-muted transition hover:text-text"
      >
        <span aria-hidden>‹</span> Back
      </Link>
      <h2 className="font-display text-3xl font-semibold tracking-tight">Enter the code</h2>
      <Suspense fallback={<VerifySkeleton />}>
        <VerifyBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function VerifyBody({ searchParams }: Pick<PageProps<"/verify">, "searchParams">) {
  const { phone, next } = await searchParams;
  const digits = cleanPhone(typeof phone === "string" ? phone : "");
  const nextPath = safeNextPath(typeof next === "string" ? next : null);
  if (!isValidPhone(digits)) redirect("/login");

  return (
    <>
      <p className="mt-1 text-muted">
        We sent a 6-digit code to <span className="font-mono text-text">{maskPhone(digits)}</span>
      </p>
      <OtpForm phone={digits} next={nextPath} />
    </>
  );
}

function VerifySkeleton() {
  return (
    <div aria-hidden className="animate-pulse motion-reduce:animate-none">
      <div className="mt-2 h-5 w-3/4 rounded-full bg-surface" />
      <div className="mt-6 grid grid-cols-6 gap-2 sm:gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[4/5] rounded-2xl bg-surface" />
        ))}
      </div>
      <div className="mt-16 h-12 rounded-full bg-surface" />
    </div>
  );
}
