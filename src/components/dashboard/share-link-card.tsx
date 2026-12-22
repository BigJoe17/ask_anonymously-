"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckIcon, CopyIcon, ExternalLinkIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ShareLinkCard({ url, username }: { url: string; username: string }) {
  const [copied, setCopied] = useState(false);
  const display = url.replace(/^https?:\/\//, "");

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

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Send me anonymous messages", text: "Ask me anything, anonymously 👀", url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copy();
  };

  return (
    <section className="bg-askly relative overflow-hidden rounded-3xl p-6 text-white shadow-glow sm:p-7">
      <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-white/15 blur-3xl" />
      <p className="text-sm font-medium text-white/80">Your ASKLY link</p>
      <p className="mt-1 truncate font-display text-2xl font-bold sm:text-3xl" title={url}>
        {display}
      </p>
      <p className="mt-2 text-sm text-white/80">Share it anywhere. Every message lands privately in your inbox.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={copy} variant="secondary" className="rounded-full text-primary">
          {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Button onClick={share} className="rounded-full border-white/30 bg-white/15 text-white hover:bg-white/25">
          <Share2Icon /> Share
        </Button>
        <Button asChild variant="ghost" className="rounded-full text-white hover:bg-white/15 hover:text-white">
          <Link href={`/u/${username}`} target="_blank">
            <ExternalLinkIcon /> Preview
          </Link>
        </Button>
      </div>
    </section>
  );
}
