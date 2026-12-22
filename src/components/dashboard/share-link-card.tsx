"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  ImageOffIcon,
  LinkIcon,
  Loader2Icon,
  QrCodeIcon,
  Share2Icon,
} from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { ShareButtons } from "@/components/share/share-buttons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { displayUrl } from "@/lib/share/qr";

const SHARE_TEXT = "Send me anonymous messages 👀";

export function ShareLinkCard({ url, username, qr }: { url: string; username: string; qr: string }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const short = displayUrl(url);
  const slash = short.indexOf("/");
  const host = slash === -1 ? short : short.slice(0, slash);
  const path = slash === -1 ? "" : short.slice(slash);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied. Paste it in your bio or story!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  };

  return (
    <section className="bg-askly relative overflow-hidden rounded-3xl p-6 text-white shadow-glow sm:p-7">
      <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-white/15 blur-3xl" />
      <div className="relative flex items-start gap-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white/80">Your ASKLY link</p>
          <p className="mt-1 truncate font-display text-3xl font-bold sm:text-4xl">@{username}</p>
          {/* The full link, compact: the domain truncates first so /u/username always shows. */}
          <button
            type="button"
            onClick={copy}
            title={`Copy ${url}`}
            className="mt-2.5 flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/50 sm:text-sm"
          >
            {copied ? <CheckIcon className="size-3.5 shrink-0" /> : <LinkIcon className="size-3.5 shrink-0" />}
            <span className="min-w-0 truncate">{host}</span>
            <span className="shrink-0 text-white">{path}</span>
          </button>
          <p className="mt-3 text-sm text-white/80">Share it anywhere. Every message lands privately in your inbox.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="hidden shrink-0 rounded-2xl bg-white p-2 shadow-lg transition-transform outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-white/60 sm:block"
          aria-label="Show QR code"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL */}
          <img src={qr} alt="" className="size-24" />
        </button>
      </div>

      <div className="relative mt-5 flex flex-wrap gap-2">
        <Button onClick={copy} variant="secondary" className="rounded-full text-primary">
          {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Button onClick={() => setOpen(true)} className="rounded-full border-white/30 bg-white/15 text-white hover:bg-white/25">
          <Share2Icon /> Share
        </Button>
        <Button
          onClick={() => setOpen(true)}
          className="rounded-full border-white/30 bg-white/15 text-white hover:bg-white/25 sm:hidden"
        >
          <QrCodeIcon /> QR
        </Button>
        <Button asChild variant="ghost" className="rounded-full text-white hover:bg-white/15 hover:text-white">
          <Link href={`/u/${username}`} target="_blank">
            <ExternalLinkIcon /> Preview
          </Link>
        </Button>
      </div>

      <ShareProfileDialog open={open} onOpenChange={setOpen} url={url} username={username} />
    </section>
  );
}

function ShareProfileDialog({
  open,
  onOpenChange,
  url,
  username,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  username: string;
}) {
  const [poster, setPoster] = useState<"loading" | "ready" | "error">("loading");
  const [downloading, setDownloading] = useState(false);

  const downloadQr = async () => {
    setDownloading(true);
    try {
      // High-resolution PNG, good for printing on posters, flyers or merch.
      const dataUrl = await QRCode.toDataURL(url, {
        width: 1200,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#1E1433", light: "#FFFFFF" },
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `askly-${username}-qr.png`;
      a.click();
      toast.success("QR code saved");
    } catch {
      toast.error("Couldn't create the QR code.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share your link</DialogTitle>
          <DialogDescription>
            Post the poster to your story, or let friends scan your QR code to send you anonymous messages.
          </DialogDescription>
        </DialogHeader>

        <div className="relative mx-auto aspect-9/16 w-full max-w-52 overflow-hidden rounded-2xl border bg-muted shadow-soft">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, uncached API image */}
          <img
            src="/api/profile/card"
            alt="Your story poster with a QR code to your profile"
            className="size-full object-cover"
            onLoad={() => setPoster("ready")}
            onError={() => setPoster("error")}
          />
          {poster !== "ready" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted text-sm text-muted-foreground">
              {poster === "loading" ? (
                <Loader2Icon className="size-6 animate-spin" aria-label="Creating poster" />
              ) : (
                <>
                  <ImageOffIcon className="size-6" />
                  Couldn&apos;t load the poster
                </>
              )}
            </div>
          ) : null}
        </div>

        <ShareButtons url={url} text={SHARE_TEXT} image={{ src: "/api/profile/card", fileName: `askly-${username}.png` }} />

        <Button variant="outline" onClick={downloadQr} disabled={downloading} className="rounded-xl">
          {downloading ? <Loader2Icon className="animate-spin" /> : <QrCodeIcon />} Download QR code only
        </Button>
      </DialogContent>
    </Dialog>
  );
}
