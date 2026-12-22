"use client";

import { useState } from "react";
import { ExternalLinkIcon, ImageOffIcon, Loader2Icon } from "lucide-react";
import { ShareButtons } from "@/components/share/share-buttons";
import { ThemePicker } from "@/components/share/theme-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Prompt } from "@/lib/prompts";
import type { CardTheme } from "@/lib/share/themes";

/**
 * Share one prompt: a story poster (with a QR code that opens your profile on
 * the prompt) plus a link for chats. Replies arrive in the normal inbox.
 */
export function PromptShareDialog({
  prompt,
  link,
  onOpenChange,
}: {
  prompt: Prompt | null;
  /** The viewer's profile URL. */
  link: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [theme, setTheme] = useState<CardTheme>("lilac");
  const [loaded, setLoaded] = useState<{ src: string; ok: boolean } | null>(null);

  if (!prompt) return null;

  const src = `/api/profile/card?${new URLSearchParams({ prompt: prompt.id, ...(theme !== "lilac" ? { theme } : {}) })}`;
  const status = loaded?.src !== src ? "loading" : loaded.ok ? "ready" : "error";
  const url = `${link}?p=${prompt.id}`;
  const text = `${prompt.text} 👀\nAnswer anonymously on ASKLY 👇`;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share this prompt</DialogTitle>
          <DialogDescription>
            People who open your link see this question and can answer anonymously. Answers land in your inbox.
          </DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto aspect-9/16 w-full max-w-52 overflow-hidden rounded-2xl border-2 bg-muted shadow-soft">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, uncached API route */}
          <img
            key={src}
            src={src}
            alt={`Story poster: ${prompt.text}`}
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

        <ShareButtons url={url} text={text} image={{ src, fileName: `askly-${prompt.id}.png` }} />

        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="mx-auto flex items-center gap-1.5 text-xs font-bold text-muted-foreground underline-offset-4 hover:underline"
        >
          Preview what visitors see <ExternalLinkIcon className="size-3.5" />
        </a>
        <p className="text-center text-[11px] text-muted-foreground">
          Sharing on WhatsApp or elsewhere shows your name as usual. Only the replies are anonymous.
        </p>
      </DialogContent>
    </Dialog>
  );
}
