import Link from "next/link";
import { getMe } from "@/lib/api";
import { displayName, getInitials } from "@/lib/format/person";

/** Round initials button that opens the profile. Fetches the user, so render it inside Suspense. */
export async function UserAvatar() {
  const me = await getMe();
  const name = displayName(me.name);
  return (
    <Link
      href="/me"
      aria-label={`Profile, ${name}`}
      className="flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-lime to-mint font-display text-sm font-bold text-ink ring-4 ring-lime/10 transition hover:ring-lime/30 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
    >
      {getInitials(name)}
    </Link>
  );
}
