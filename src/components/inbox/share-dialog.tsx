"use client";

import { useState } from "react";
import { ImageOffIcon, Loader2Icon } from "lucide-react";
import { ShareButtons } from "@/components/share/share-buttons";
import { ThemePicker } from "@/components/share/theme-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { CardTheme } from "@/lib/share/themes";
import type { InboxMessage } from "@/lib/types";

type Props = {
  message: InboxMessage;
  username: string;
  /** Whether the viewer's profile shows public answers (so answer links resolve). */
  showAnswers: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Share a message as a story image (with a QR code back to your profile), with
 * or without your answer, to WhatsApp, Instagram, Snapchat and more. The image
 * never shows who sent the message.
 */
export function ShareDialog({ message, username, showAnswers, open, onOpenChange }: Props) {
  const hasReply = Boolean(message.reply);
  const [includeAnswer, setIncludeAnswer] = useState(hasReply);
  const [theme, setTheme] = useState<CardTheme>("lilac");
  const [showHandle, setShowHandle] = useState(true);
  const [loaded, setLoaded] = useState<{ src: string; ok: boolean } | null>(null);

  const withAnswer = includeAnswer && hasReply;
  // The reply's updatedAt busts the browser cache when the answer is edited.
  const src = `/api/messages/${message.id}/card?${new URLSearchParams({
    ...(withAnswer ? { answer: "1" } : {}),
    ...(theme !== "lilac" ? { theme } : {}),
    ...(showHandle ? {} : { handle: "0" }),
    v: message.reply?.updatedAt ?? "0",
  })}`;
  const status = loaded?.src !== src ? "loading" : loaded.ok ? "ready" : "error";

  // Link to the public answer when it exists publicly, otherwise to the profile.
  const answerIsLinkable = withAnswer && Boolean(message.reply?.isPublic) && showAnswers;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = answerIsLinkable ? `${origin}/u/${username}/a/${message.reply!.id}` : `${origin}/u/${username}`;
  const text = shareText(message.prompt, withAnswer);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share</DialogTitle>
          <DialogDescription>Post it to your story or send it to friends. It never shows who sent the message.</DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto aspect-9/16 w-full max-w-52 overflow-hidden rounded-2xl border-2 bg-muted shadow-soft">
          {/* A plain <img>: the source is a private, uncached API route, not a static asset. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={src}
            src={src}
            alt={withAnswer ? "Story card with the question and your answer" : "Story card with the question"}
            className="size-full object-cover"
            onLoad={() => setLoaded({ src, ok: true })}
            onError={() => setLoaded({ src, ok: false })}
          />
          {status !== "ready" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted text-sm text-muted-foreground">
              {status === "loading" ? (
                <Loader2Icon className="size-6 animate-spin" aria-label="Creating image" />
              ) : (
                <>
                  <ImageOffIcon className="size-6" />
                  Couldn&apos;t load the preview
                </>
              )}
            </div>
          ) : null}
        </div>

        <ThemePicker value={theme} onChange={setTheme} />

        <label className="flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5">
          <span className="text-sm">
            <span className="font-medium">Show my @username</span>
            <span className="block text-xs text-muted-foreground">Turn off for a card without your handle or profile QR.</span>
          </span>
          <Switch checked={showHandle} onCheckedChange={setShowHandle} aria-label="Show my username" />
        </label>

        {hasReply ? (
          <label className="flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5">
            <span className="text-sm font-medium">Include my answer</span>
            <Switch checked={includeAnswer} onCheckedChange={setIncludeAnswer} aria-label="Include my answer" />
          </label>
        ) : null}

        <ShareButtons url={url} text={text} image={{ src, fileName: `askly-${message.id.slice(0, 8)}.png` }} />
      </DialogContent>
    </Dialog>
  );
}

/** The caption that goes with the card: names the question when there was one. */
export function shareText(prompt: string | null, withAnswer: boolean): string {
  if (prompt) {
    return withAnswer
      ? `I asked “${prompt}” and someone answered 👀 Here's my reply. Your turn, anonymously:`
      : `I asked “${prompt}” and someone said this 👀 Your turn, anonymously:`;
  }
  return withAnswer ? "I answered this on ASKLY 👀 Ask me anything:" : "Someone asked me this 👀 Ask me anything anonymously:";
}
