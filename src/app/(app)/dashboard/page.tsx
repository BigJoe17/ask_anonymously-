import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InboxIcon, PauseCircleIcon, SettingsIcon } from "lucide-react";
import { ShareLinkCard } from "@/components/dashboard/share-link-card";
import { LiveStats } from "@/components/dashboard/live-stats";
import { RecentMessages } from "@/components/dashboard/recent-messages";
import { MessageCardSkeleton } from "@/components/inbox/message-card";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/lib/auth/session";
import { profileUrl } from "@/lib/env";
import { qrSvgDataUrl } from "@/lib/share/qr";
import { getInboxStats, listInbox } from "@/lib/services/inbox";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const viewer = await requireViewer("/dashboard");
  const supabase = await createClient();
  const [stats, recent] = await Promise.all([
    getInboxStats(supabase, viewer.id),
    listInbox(supabase, viewer.id, { limit: 5 }),
  ]);
  const { profile } = viewer;
  const name = profile.display_name || profile.username;
  const link = profileUrl(profile.username);
  const qr = await qrSvgDataUrl(link);

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex items-center gap-4">
        <UserAvatar name={name} src={profile.avatar_url} className="size-14" />
        <div className="min-w-0">
          <h1 className="font-display truncate text-2xl font-bold sm:text-3xl">Hey, {name} 👋</h1>
          <p className="truncate text-sm text-muted-foreground">
            @{profile.username}
            {profile.bio ? ` · ${profile.bio}` : ""}
          </p>
        </div>
      </div>

      {!profile.accepting_messages ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <PauseCircleIcon className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="flex-1">Your inbox is paused, so nobody can send you messages right now.</p>
          <Link href="/settings" className="font-semibold text-primary hover:underline">
            Resume
          </Link>
        </div>
      ) : null}

      <ShareLinkCard url={link} username={profile.username} qr={qr} />
      <LiveStats total={stats.total} unread={stats.unread} answered={stats.answered} />

      <div className="grid grid-cols-2 gap-3">
        <Link href="/inbox" className="flex items-center gap-3 rounded-3xl border bg-card p-4 transition-colors hover:border-primary/30">
          <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary"><InboxIcon className="size-5" /></span>
          <span className="font-medium">Inbox</span>
        </Link>
        <Link href="/settings" className="flex items-center gap-3 rounded-3xl border bg-card p-4 transition-colors hover:border-primary/30">
          <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary"><SettingsIcon className="size-5" /></span>
          <span className="font-medium">Settings</span>
        </Link>
      </div>

      <RecentMessages initial={recent.messages} />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <Skeleton className="h-48 w-full rounded-3xl" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}
      </div>
      <MessageCardSkeleton />
    </div>
  );
}
