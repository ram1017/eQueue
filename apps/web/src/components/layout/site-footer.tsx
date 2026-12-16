import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { QueueStrip } from "./queue-strip";

const LINKS = [
  { label: "About", href: "/about" },
  { label: "Help", href: "/help" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
] as const;

/**
 * Minimal footer for signed-in pages: the moving queue, brand line, a few links, copyright.
 * Bottom padding keeps it clear of the bottom bar (phones) and the floating "+" (everywhere).
 */
export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-44 sm:px-6 md:pb-28 lg:px-8 xl:max-w-7xl">
      <QueueStrip />
      <div className="mt-4 flex flex-col gap-5 border-t border-line pt-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Logo size="sm" />
          <p className="text-sm text-muted">Skip the line, not the moment.</p>
        </div>
        {/* TODO: About, Help, Privacy and Terms pages are not built yet. */}
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-1 text-sm text-muted">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center px-2 transition hover:text-text motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mt-4 text-xs text-muted/70">© 2026 eQueue</p>
    </footer>
  );
}
