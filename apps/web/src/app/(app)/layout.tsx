import { Suspense } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { CreateFab } from "@/components/layout/create-fab";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { TopNav } from "@/components/layout/top-nav";

/**
 * Signed-in shell: top bar everywhere, footer, bottom navigation on phones (the footer leaves room for it).
 * Content is centred and capped (1152px, 1280px from xl) so a 1440px laptop gets calm margins.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col overflow-x-clip">
      {/* faint neutral light at the top; lime stays an accent, not a wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[24rem] bg-gradient-to-b from-white/[0.03] to-transparent"
      />
      <OfflineBanner />
      <TopNav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-14 sm:px-6 lg:px-8 xl:max-w-7xl xl:pt-10">
        {children}
      </main>
      <SiteFooter />
      {/* both read the URL; on dynamic routes that must sit in Suspense */}
      <Suspense fallback={null}>
        <BottomNav />
        <CreateFab />
      </Suspense>
    </div>
  );
}
