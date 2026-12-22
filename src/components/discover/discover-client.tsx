"use client";

import { useState } from "react";
import { CalendarDaysIcon, Share2Icon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PROMPT_CATEGORIES, promptsIn, type Prompt, type PromptCategoryId } from "@/lib/prompts";
import { cn } from "@/lib/utils";
import { PromptShareDialog } from "./prompt-share-dialog";

type CampaignView = { id: string; title: string; tagline: string; emoji: string; prompts: Prompt[] };

export function DiscoverClient({
  link,
  daily,
  campaign,
}: {
  link: string;
  daily: Prompt;
  campaign: CampaignView | null;
}) {
  const [category, setCategory] = useState<PromptCategoryId>(campaign ? "year-end" : "personal");
  const [sharing, setSharing] = useState<Prompt | null>(null);
  const current = PROMPT_CATEGORIES.find((c) => c.id === category)!;

  return (
    <div className="animate-pop space-y-7">
      <header>
        <h1 className="font-display text-3xl uppercase">Discover</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground">
          Pick a question, share it, and get anonymous answers in your inbox.
        </p>
      </header>

      {campaign ? (
        <section
          aria-labelledby="campaign-title"
          className="bg-askly relative overflow-hidden rounded-2xl border-2 border-[#111] p-5 text-[#111] shadow-nb-lg sm:p-7"
        >
          <p className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
            <span aria-hidden>{campaign.emoji}</span> Seasonal
          </p>
          <h2 id="campaign-title" className="font-display mt-2 text-2xl leading-tight sm:text-3xl">
            {campaign.title}
          </h2>
          <p className="mt-2 max-w-md text-sm font-medium">{campaign.tagline}</p>
          <ul className="mt-5 grid gap-2.5">
            {campaign.prompts.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSharing(p)}
                  className="nb-press flex w-full items-center gap-3 rounded-xl border-2 border-[#111] bg-white px-4 py-3 text-left text-sm font-bold shadow-nb-sm"
                >
                  <span className="flex-1">{p.text}</span>
                  <Share2Icon className="size-4 shrink-0" aria-hidden />
                  <span className="sr-only">Share</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="daily-title" className="rounded-2xl border-2 bg-card p-5 shadow-nb sm:p-6">
        <p id="daily-title" className="flex items-center gap-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">
          <CalendarDaysIcon className="size-4" aria-hidden /> Prompt of the day
        </p>
        <p className="font-display mt-2 text-xl leading-snug sm:text-2xl">{daily.text}</p>
        <Button className="mt-4" onClick={() => setSharing(daily)}>
          <Share2Icon /> Share it
        </Button>
      </section>

      <section aria-labelledby="browse-title" className="space-y-4">
        <h2 id="browse-title" className="font-display text-xl uppercase">
          Browse questions
        </h2>
        <div role="tablist" aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {PROMPT_CATEGORIES.map((c) => {
            const active = c.id === category;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="prompt-list"
                onClick={() => setCategory(c.id)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border-2 px-3.5 py-2 text-sm font-bold whitespace-nowrap transition-colors duration-150",
                  active ? cn("border-[#111] text-[#111] shadow-nb-sm", c.tone) : "border-border bg-card hover:bg-muted",
                )}
              >
                <span aria-hidden>{c.emoji}</span> {c.label}
              </button>
            );
          })}
        </div>
        <p className="text-sm font-medium text-muted-foreground">{current.description}</p>
        <ul id="prompt-list" role="tabpanel" className="grid gap-3 sm:grid-cols-2">
          {promptsIn(category).map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSharing(p)}
                className="nb-press flex h-full w-full flex-col items-start gap-3 rounded-2xl border-2 bg-card p-4 text-left shadow-nb"
              >
                <SparklesIcon className="size-4 text-muted-foreground" aria-hidden />
                <span className="flex-1 font-bold">{p.text}</span>
                <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                  <Share2Icon className="size-3.5" aria-hidden /> Tap to share
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <PromptShareDialog key={sharing?.id ?? "none"} prompt={sharing} link={link} onOpenChange={(o) => !o && setSharing(null)} />
    </div>
  );
}
