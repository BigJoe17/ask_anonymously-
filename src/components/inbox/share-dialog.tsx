"use client";

import { useState } from "react";
import { CheckIcon, DownloadIcon, ImageOffIcon, LinkIcon, Loader2Icon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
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
 * Share a message as a story-sized image (with or without your answer), or copy
 * a link to the public answer. The image never shows who sent the message.
 */
export function ShareDialog({ message, username, showAnswers, open, onOpenChange }: Props) {
  const hasReply = Boolean(message.reply);
  const [includeAnswer, setIncludeAnswer] = useState(hasReply);
  const [loaded, setLoaded] = useState<{ src: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<"share" | "download" | null>(null);
  const [copied, setCopied] = useState(false);

  const withAnswer = includeAnswer && hasReply;
  // The reply's updatedAt busts the browser cache when the answer is edited.
  const src = `/api/messages/${message.id}/card?${new URLSearchParams({
    ...(withAnswer ? { answer: "1" } : {}),
    v: message.reply?.updatedAt ?? "0",
  })}`;

  const status = loaded?.src !== src ? "loading" : loaded.ok ? "ready" : "error";

  const answerIsLinkable = Boolean(message.reply?.isPublic) && showAnswers;
  const link = () =>
    answerIsLinkable
      ? `${window.location.origin}/u/${username}/a/${message.reply!.id}`
      : `${window.location.origin}/u/${username}`;

  const fetchImage = async (): Promise<File | null> => {
    const res = await fetch(src, { cache: "no-store" });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
      toast.error(res.status === 429 ? "Slow down a little and try again." : "Couldn't create the image.");
      return null;
    }
    const blob = await res.blob();
    return new File([blob], `askly-${message.id.slice(0, 8)}.png`, { type: "image/png" });
  };

  const download = async (file?: File | null) => {
    setBusy("download");
    try {
      const f = file ?? (await fetchImage());
      if (!f) return;
      const url = URL.createObjectURL(f);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Image saved. Add it to your story!");
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    setBusy("share");
    let file: File | null = null;
    try {
      file = await fetchImage();
      if (!file) return;
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: `Ask me anything 👀 ${link()}` });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    } finally {
      setBusy(null);
    }
    // No file sharing (most desktops): fall back to saving the image.
    if (file) await download(file);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      toast.success(answerIsLinkable ? "Answer link copied" : "Profile link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share to your story</DialogTitle>
          <DialogDescription>The image never shows who sent the message.</DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto aspect-9/16 w-full max-w-60 overflow-hidden rounded-2xl border bg-muted shadow-soft">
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

        {hasReply ? (
          <label className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5">
            <span className="text-sm font-medium">Include my answer</span>
            <Switch checked={includeAnswer} onCheckedChange={setIncludeAnswer} aria-label="Include my answer" />
          </label>
        ) : null}

        <DialogFooter className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button variant="outline" onClick={copyLink} className="rounded-xl">
            {copied ? <CheckIcon /> : <LinkIcon />} Copy link
          </Button>
          <Button variant="outline" onClick={() => download()} disabled={busy !== null} className="rounded-xl">
            {busy === "download" ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />} Save
          </Button>
          <Button onClick={share} disabled={busy !== null} className="rounded-xl shadow-glow">
            {busy === "share" ? <Loader2Icon className="animate-spin" /> : <Share2Icon />} Share
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
