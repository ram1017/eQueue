import { Suspense } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { TopNav } from "@/components/layout/top-nav";

/**
 * Signed-in shell: top bar everywhere, bottom navigation on phones.
 * Content is centred and capped (1152px, 1280px from xl) so a 1440px laptop gets calm margins.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col overflow-x-clip">
      {/* ambient lime light behind the content */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-gradient-to-b from-lime/[0.10] via-mint/[0.05] to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-[-8rem] -z-10 size-[30rem] animate-float rounded-full bg-lime/[0.16] blur-3xl motion-reduce:animate-none"
      />
      <OfflineBanner />
      <TopNav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 sm:px-6 md:pb-14 lg:px-8 xl:max-w-7xl xl:pt-10">
        {children}
      </main>
      {/* reads the URL for the active item; on dynamic routes that must sit in Suspense */}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
