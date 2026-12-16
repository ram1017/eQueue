import Link from "next/link";
import type { ActivityView } from "./views";

const OPTIONS: readonly { id: ActivityView; label: string; href: string }[] = [
  { id: "joined", label: "Joined", href: "/activity" },
  { id: "hosted", label: "Hosted", href: "/activity?view=hosted" },
];

/** Small Joined / Hosted switch. Links, so each view can be shared and refreshed. */
export function ActivitySwitch({ active }: { active: ActivityView }) {
  return (
    <nav aria-label="Activity view" className="inline-flex rounded-xl border border-line bg-white/[0.03] p-1">
      {OPTIONS.map((option) => {
        const isActive = option.id === active;
        return (
          <Link
            key={option.id}
            href={option.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-11 min-w-24 items-center justify-center rounded-lg px-4 text-sm font-semibold transition duration-200
              motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
              ${isActive ? "bg-surface text-text ring-1 ring-line" : "text-muted hover:text-text"}`}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}
