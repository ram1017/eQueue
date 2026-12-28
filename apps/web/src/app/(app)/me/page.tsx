import type { Metadata } from "next";
import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { SectionLabel } from "@/components/ui/section-label";
import { LogoutButton } from "@/features/profile/logout-button";
import { NameEditor } from "@/features/profile/name-editor";
import { NotifyEmailEditor } from "@/features/profile/notify-email-editor";
import { profileStats } from "@/features/profile/stats";
import { getMe, getMyBookings, getMyEvents } from "@/lib/api";
import { displayName, getInitials } from "@/lib/format/person";
import type { IconName } from "@/types";

export const metadata: Metadata = { title: "Profile" };

/** Profile (design reference "Profile", `GET /me`): who you are, your numbers, your events, and Log out. */
export default async function ProfilePage() {
  const [me, upcoming, past, hosted] = await Promise.all([
    getMe(),
    getMyBookings("upcoming"),
    getMyBookings("past"),
    getMyEvents(),
  ]);
  const stats = profileStats([...upcoming, ...past]);
  const links: { href: string; icon: IconName; label: string; detail: string }[] = [
    { href: "/activity", icon: "ticket", label: "Joined queues", detail: `${upcoming.length} coming up` },
    { href: "/activity?view=hosted", icon: "clock", label: "Your events", detail: `${hosted.length} hosted` },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <header className="flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden
          className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-lime to-mint font-display text-2xl font-bold text-ink ring-8 ring-lime/10"
        >
          {getInitials(displayName(me.name))}
        </span>
        <NameEditor name={me.name} />
        {me.verified && (
          <Chip tone="ok">
            <Icon name="check" className="size-3.5" />
            Verified
          </Chip>
        )}
      </header>

      <NotifyEmailEditor email={me.notifyEmail} />

      <section aria-labelledby="stats-title">
        <SectionLabel>
          <span id="stats-title">Your queues</span>
        </SectionLabel>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          {(
            [
              ["Bookings", stats.bookings],
              ["Attended", stats.attended],
              ["No-shows", stats.noShows],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-surface/60 p-4">
              <dt className="font-mono text-[0.7rem] tracking-wide text-muted uppercase">{label}</dt>
              <dd className="mt-1 font-display text-3xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label="Your activity" className="overflow-hidden rounded-2xl border border-line bg-surface/60">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex min-h-14 items-center gap-3 border-b border-line px-4 transition last:border-b-0 hover:bg-surface
              focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-lime motion-reduce:transition-none"
          >
            <Icon name={link.icon} className="size-5 text-lime" />
            <span className="flex-1 font-medium">{link.label}</span>
            <span className="text-sm text-muted">{link.detail}</span>
            <Icon name="chevron-right" className="size-5 text-muted" />
          </Link>
        ))}
      </nav>

      <LogoutButton />
    </div>
  );
}
