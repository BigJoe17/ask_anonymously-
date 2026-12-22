"use client";

import { useRef, useState } from "react";
import { CalendarDaysIcon, LinkIcon, PinIcon, PinOffIcon, Share2Icon, SparklesIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ShareButtons } from "@/components/share/share-buttons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { PROMPT_CATEGORIES, getPrompt, promptsIn, type Prompt, type PromptCategoryId } from "@/lib/prompts";
import { cn } from "@/lib/utils";
import { PromptShareDialog } from "./prompt-share-dialog";

type CampaignView = { id: string; title: string; tagline: string; emoji: string; prompts: Prompt[] };

const MAX_PINNED = 6;

export function DiscoverClient({
  link,
  username,
  pinned: initialPinned,
  daily,
  campaign,
}: {
  link: string;
  username: string;
  pinned: string[];
  daily: Prompt;
  campaign: CampaignView | null;
}) {
  const [category, setCategory] = useState<PromptCategoryId>(campaign ? "year-end" : "personal");
  const [sharing, setSharing] = useState<Prompt | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [pinned, setPinned] = useState(() => initialPinned.filter((id) => getPrompt(id)));
  // Last list the server accepted, so a failed save rolls back to it.
  const confirmed = useRef(pinned);
  const current = PROMPT_CATEGORIES.find((c) => c.id === category)!;

  const savePinned = async (next: string[]) => {
    setPinned(next);
    const res = await apiFetch<{ featuredPrompts: string[] }>("/api/profile", {
      method: "PATCH",
      json: { featuredPrompts: next },
    });
    if (!res.ok) {
      setPinned(confirmed.current);
      toast.error(res.error.message);
      return;
    }
    confirmed.current = res.data.featuredPrompts;
  };

  const togglePin = (prompt: Prompt) => {
    if (pinned.includes(prompt.id)) return void savePinned(pinned.filter((id) => id !== prompt.id));
    if (pinned.length >= MAX_PINNED) {
      toast.error(`You can pin up to ${MAX_PINNED} questions`, { description: "Unpin one to make room." });
      return;
    }
    void savePinned([...pinned, prompt.id]);
    toast.success("Added to your link", { description: "Visitors can now pick this question." });
  };

  const pinButton = (prompt: Prompt, className?: string) => {
    const on = pinned.includes(prompt.id);
    return (
      <button
        type="button"
        onClick={() => togglePin(prompt)}
        aria-pressed={on}
        aria-label={on ? `Remove from your link: ${prompt.text}` : `Add to your link: ${prompt.text}`}
        title={on ? "On your link (tap to remove)" : "Add to your link"}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150 active:scale-90",
          on ? "border-[#111] bg-sun text-[#111] shadow-nb-sm" : "border-border bg-card hover:bg-muted",
          className,
        )}
      >
        <PinIcon className={cn("size-4", on && "fill-current")} />
      </button>
    );
  };

  const pinnedPrompts = pinned.map((id) => getPrompt(id)).filter((p): p is Prompt => p !== null);

  return (
    <div className="animate-pop space-y-7">
      <header>
        <h1 className="font-display text-3xl uppercase">Discover</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground">
          Pin questions to your link and let people pick what they want to answer, or share one question on its own.
        </p>
      </header>

      {/* Your main link */}
      <section aria-labelledby="your-link-title" className="rounded-2xl border-2 border-[#111] bg-card p-5 shadow-nb-lg sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="your-link-title" className="font-display text-xl uppercase">
              On your link
            </h2>
            <p className="mt-0.5 text-xs font-bold text-muted-foreground">
              {pinnedPrompts.length}/{MAX_PINNED} questions · visitors pick one, or write their own
            </p>
          </div>
          <Button size="sm" onClick={() => setLinkOpen(true)}>
            <Share2Icon /> Share
          </Button>
        </div>

        {pinnedPrompts.length ? (
          <ul className="mt-4 grid gap-2">
            {pinnedPrompts.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 rounded-xl border-2 border-border bg-secondary/40 py-2 pr-2 pl-3.5 text-sm font-bold"
              >
                <span className="flex-1">{p.text}</span>
                <button
                  type="button"
                  onClick={() => togglePin(p)}
                  className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/10"
                  aria-label={`Remove: ${p.text}`}
                  title="Remove"
                >
                  <XIcon className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 flex items-start gap-2 rounded-xl border-2 border-dashed p-3.5 text-sm font-medium text-muted-foreground">
            <PinOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Tap the pin on any question below to add it.
              {campaign ? " Until you do, your link shows the seasonal questions." : " Until you do, your link shows only a message box."}
            </span>
          </p>
        )}
      </section>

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
              <li key={p.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSharing(p)}
                  className="nb-press flex min-w-0 flex-1 items-center gap-3 rounded-xl border-2 border-[#111] bg-white px-4 py-3 text-left text-sm font-bold shadow-nb-sm"
                >
                  <span className="flex-1">{p.text}</span>
                  <Share2Icon className="size-4 shrink-0" aria-hidden />
                  <span className="sr-only">Share</span>
                </button>
                {pinButton(p, "border-[#111] text-[#111]")}
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            className="mt-4 border-[#111] bg-white text-[#111]"
            onClick={() => {
              const ids = campaign.prompts.map((p) => p.id).slice(0, MAX_PINNED);
              void savePinned(ids);
              toast.success("Your link now shows these questions");
            }}
          >
            <PinIcon /> Put all of these on my link
          </Button>
        </section>
      ) : null}

      <section aria-labelledby="daily-title" className="rounded-2xl border-2 bg-card p-5 shadow-nb sm:p-6">
        <p id="daily-title" className="flex items-center gap-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">
          <CalendarDaysIcon className="size-4" aria-hidden /> Prompt of the day
        </p>
        <p className="font-display mt-2 text-xl leading-snug sm:text-2xl">{daily.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <Button onClick={() => setSharing(daily)}>
            <Share2Icon /> Share it
          </Button>
          {pinButton(daily)}
        </div>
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
            <li key={p.id} className="relative">
              <button
                type="button"
                onClick={() => setSharing(p)}
                className="nb-press flex h-full w-full flex-col items-start gap-3 rounded-2xl border-2 bg-card p-4 pr-14 text-left shadow-nb"
              >
                <SparklesIcon className="size-4 text-muted-foreground" aria-hidden />
                <span className="flex-1 font-bold">{p.text}</span>
                <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                  <Share2Icon className="size-3.5" aria-hidden /> Tap to share
                </span>
              </button>
              {pinButton(p, "absolute top-3 right-3")}
            </li>
          ))}
        </ul>
      </section>

      <PromptShareDialog key={sharing?.id ?? "none"} prompt={sharing} link={link} onOpenChange={(o) => !o && setSharing(null)} />

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Share your link</DialogTitle>
            <DialogDescription>
              {pinnedPrompts.length
                ? `Everyone gets the same link and picks one of your ${pinnedPrompts.length} questions, or writes their own.`
                : "Everyone gets the same link and can send you anything."}
            </DialogDescription>
          </DialogHeader>
          <p className="flex items-center gap-2 truncate rounded-xl border-2 px-3 py-2 text-sm font-bold">
            <LinkIcon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{link.replace(/^https?:\/\//, "")}</span>
          </p>
          <ShareButtons
            url={link}
            text={
              pinnedPrompts.length
                ? "Pick a question and answer me anonymously 👀"
                : "Send me anonymous messages 👀"
            }
            image={{ src: "/api/profile/card", fileName: `askly-${username}.png` }}
          />
          <p className="text-center text-[11px] text-muted-foreground">
            Sharing shows your name as usual. Only the replies are anonymous.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
