import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverClient } from "@/components/discover/discover-client";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/lib/auth/session";
import { profileUrl } from "@/lib/env";
import { activeCampaign, campaignPrompts, dailyPrompt } from "@/lib/prompts";

export const metadata: Metadata = { title: "Discover" };

export default function DiscoverPage() {
  return (
    <Suspense fallback={<DiscoverSkeleton />}>
      <Discover />
    </Suspense>
  );
}

async function Discover() {
  const viewer = await requireViewer("/discover");
  // Read the clock after the session so this stays a per-request render.
  const now = new Date();
  const campaign = activeCampaign(now);
  const { profile } = viewer;

  return (
    <DiscoverClient
      link={profileUrl(profile.username)}
      username={profile.username}
      pinned={profile.featured_prompts ?? []}
      daily={dailyPrompt(now)}
      campaign={
        campaign
          ? { id: campaign.id, title: campaign.title, tagline: campaign.tagline, emoji: campaign.emoji, prompts: campaignPrompts(campaign) }
          : null
      }
    />
  );
}

function DiscoverSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading prompts">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-56 w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 w-28 rounded-full" />)}
      </div>
    </div>
  );
}
