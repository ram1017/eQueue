import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollQueueBar } from "./scroll-queue-bar";
import { UserAvatar } from "./user-avatar";

/** Sticky glass bar: brand, "Enter code" (from md) and the profile button. Its bottom edge is the scroll queue bar. */
export function TopNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8 xl:max-w-7xl">
        <Link
          href="/"
          aria-label="eQueue home"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime"
        >
          <Logo size="sm" />
        </Link>
        <div className="flex-1" />
        {/* TODO(F3): the code field lives in the join card; this jumps to it. */}
        <ButtonLink href="/#join" variant="ink" className="min-h-11 max-md:hidden">
          Enter code
        </ButtonLink>
        <Suspense fallback={<Skeleton className="size-11 rounded-full" />}>
          <UserAvatar />
        </Suspense>
      </div>
      {/* reads the URL; on dynamic routes that must sit in Suspense */}
      <Suspense fallback={null}>
        <ScrollQueueBar />
      </Suspense>
    </header>
  );
}
