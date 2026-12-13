import Link from "next/link";

// Placeholder until the Home tabs (Phase 1, group B) are built.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-4xl text-lime">eQueue</h1>
      <Link href="/login" className="text-muted underline underline-offset-4 hover:text-text">
        Sign in
      </Link>
    </main>
  );
}
