import { PushPrompt } from "@/components/push/push-prompt";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon, InboxIcon, PauseCircleIcon, SettingsIcon, SparklesIcon } from "lucide-react";
import { ShareLinkCard } from "@/components/dashboard/share-link-card";
import { LiveStats } from "@/components/dashboard/live-stats";
import { RecentMessages } from "@/components/dashboard/recent-messages";
import { MessageCardSkeleton } from "@/components/inbox/message-card";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/lib/auth/session";
import { profileUrl } from "@/lib/env";
import { activeCampaign, dailyPrompt } from "@/lib/prompts";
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
  const now = new Date();
  const campaign = activeCampaign(now);

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex items-center gap-4">
        <UserAvatar name={name} src={profile.avatar_url} className="size-14" />
        <div className="min-w-0">
          <h1 className="font-display truncate text-2xl uppercase sm:text-3xl">Hey, {name}</h1>
          <p className="truncate text-sm font-medium text-muted-foreground">
            @{profile.username}
            {profile.bio ? ` · ${profile.bio}` : ""}
          </p>
        </div>
      </div>

      {!profile.accepting_messages ? (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-[#111] bg-secondary px-4 py-3 text-sm font-medium text-[#111] shadow-nb">
          <PauseCircleIcon className="size-5 shrink-0" />
          <p className="flex-1">Your inbox is paused, so nobody can send you messages right now.</p>
          <Link href="/settings" className="font-bold underline decoration-2 underline-offset-4">
            Resume
          </Link>
        </div>
      ) : null}

      <ShareLinkCard url={link} username={profile.username} qr={qr} />
      <PushPrompt />
      <Link
        href="/discover"
        className="nb-press flex items-center gap-4 rounded-2xl border-2 bg-card p-4 shadow-nb"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-[#111] bg-sun text-xl text-[#111]">
          {campaign ? <span aria-hidden>{campaign.emoji}</span> : <SparklesIcon className="size-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold tracking-wider text-muted-foreground uppercase">
            {campaign ? "Seasonal prompts" : "Prompt of the day"}
          </span>
          <span className="line-clamp-2 font-bold">{campaign ? campaign.title : dailyPrompt(now).text}</span>
        </span>
        <ArrowRightIcon className="size-5 shrink-0" aria-hidden />
      </Link>
      <LiveStats total={stats.total} unread={stats.unread} answered={stats.answered} />

      <div className="grid grid-cols-2 gap-3">
        <Link href="/inbox" className="nb-press flex items-center gap-3 rounded-2xl border-2 bg-card p-4 shadow-nb">
          <span className="grid size-10 place-items-center rounded-xl border-2 border-[#111] bg-primary text-[#111]"><InboxIcon className="size-5" /></span>
          <span className="font-bold">Inbox</span>
        </Link>
        <Link href="/settings" className="nb-press flex items-center gap-3 rounded-2xl border-2 bg-card p-4 shadow-nb">
          <span className="grid size-10 place-items-center rounded-xl border-2 border-[#111] bg-secondary text-[#111]"><SettingsIcon className="size-5" /></span>
          <span className="font-bold">Settings</span>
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
      <Skeleton className="h-48 w-full rounded-2xl" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
      <MessageCardSkeleton />
    </div>
  );
}
