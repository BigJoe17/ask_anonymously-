import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { LiveProvider } from "@/components/app/live-provider";
import { NotificationBell } from "@/components/app/notification-bell";
import { MobileTabs, MobileUserMenu, SidebarContent } from "@/components/app/shell-parts";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";

function SidebarSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full rounded-xl" />
      ))}
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <LiveProvider>
      <div className="bg-aurora flex min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 border-r border-border/60 bg-card/40 p-4 lg:flex">
          <div className="px-2 pt-2">
            <Logo href="/dashboard" />
          </div>
          <Suspense fallback={<SidebarSkeleton />}>
            <SidebarContent />
          </Suspense>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="glass sticky top-0 z-30 border-b border-border/60">
            <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
              <div className="lg:hidden">
                <Logo href="/dashboard" />
              </div>
              <div className="hidden lg:block" />
              <div className="flex items-center gap-1">
                <ThemeToggle className="hidden lg:inline-flex" />
                <NotificationBell />
                <div className="lg:hidden">
                  <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
                    <MobileUserMenu />
                  </Suspense>
                </div>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pb-12">{children}</main>
        </div>

        <Suspense fallback={null}>
          <MobileTabs />
        </Suspense>
      </div>
    </LiveProvider>
  );
}
