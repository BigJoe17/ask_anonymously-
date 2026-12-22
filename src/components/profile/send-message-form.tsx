"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, Loader2Icon, SendIcon, UserRoundIcon, VenetianMaskIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";
import { LIMITS, type SenderMode } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { Turnstile } from "./turnstile";

type Props = {
  username: string;
  displayName: string;
  allowAnonymous: boolean;
  allowIdentified: boolean;
  turnstileSiteKey?: string;
};

type Viewer = { state: "loading" } | { state: "anonymous" } | { state: "signed-in"; userId: string };

export function SendMessageForm({ username, displayName, allowAnonymous, allowIdentified, turnstileSiteKey }: Props) {
  const [viewer, setViewer] = useState<Viewer>({ state: "loading" });
  const [mode, setMode] = useState<SenderMode>(allowAnonymous ? "anonymous" : "identified");
  const [content, setContent] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve()
      .then(() => createClient().auth.getSession())
      .then(({ data }) =>
        setViewer(data.session ? { state: "signed-in", userId: data.session.user.id } : { state: "anonymous" }),
      )
      .catch(() => setViewer({ state: "anonymous" }));
  }, []);

  const needsLogin = mode === "identified" && viewer.state === "anonymous";
  const needsCaptcha = mode === "anonymous" && Boolean(turnstileSiteKey) && !captchaToken;
  const remaining = LIMITS.messageMax - content.length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || needsLogin) return;
    setStatus("sending");
    setError(null);
    const res = await apiFetch<{ sent: boolean }>("/api/messages", {
      method: "POST",
      json: { username, content, mode, website, captchaToken: captchaToken ?? undefined },
    });
    if (!res.ok) {
      setStatus("idle");
      setError(res.error.message);
      setCaptchaReset((n) => n + 1);
      return;
    }
    setStatus("sent");
    setContent("");
    setCaptchaReset((n) => n + 1);
  };

  if (status === "sent") {
    return (
      <div className="animate-pop space-y-5 rounded-3xl border bg-card p-8 text-center shadow-soft" role="status">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-success/15 text-success">
          <CheckIcon className="size-8" strokeWidth={3} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold">Sent!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "anonymous"
              ? `Your message is on its way to ${displayName}. They won't see who sent it.`
              : `Your message is on its way to ${displayName}, with your name on it.`}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="outline" className="rounded-full" onClick={() => setStatus("idle")}>
            Send another
          </Button>
          {viewer.state !== "signed-in" ? (
            <Button asChild className="rounded-full shadow-glow">
              <Link href="/signup">
                Get your own messages <ArrowRightIcon />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {allowAnonymous && allowIdentified ? (
        <div role="radiogroup" aria-label="How to send" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
          {(
            [
              { value: "anonymous", label: "Anonymous", icon: VenetianMaskIcon },
              { value: "identified", label: "With my name", icon: UserRoundIcon },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={mode === opt.value}
              onClick={() => setMode(opt.value)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all",
                mode === opt.value ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <opt.icon className="size-4" /> {opt.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          {allowAnonymous ? "Messages are sent anonymously." : `${displayName} only accepts messages with a name.`}
        </p>
      )}

      <div className="relative overflow-hidden rounded-3xl border-2 border-primary/20 bg-card shadow-soft transition-colors focus-within:border-primary/60">
        <label htmlFor="message" className="sr-only">
          Your message
        </label>
        <Textarea
          id="message"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={LIMITS.messageMax}
          rows={5}
          placeholder={mode === "anonymous" ? "Send me an anonymous message…" : "Say something…"}
          className="min-h-36 resize-none border-0 bg-transparent px-5 pt-5 pb-9 text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
          required
        />
        <span className={cn("absolute right-4 bottom-3 text-xs tabular-nums text-muted-foreground", remaining < 40 && "text-destructive")}>
          {remaining}
        </span>
      </div>

      {/* Honeypot: hidden from people and assistive tech. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
        </label>
      </div>

      {mode === "anonymous" ? <Turnstile siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} /> : null}

      {error ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3.5 py-2.5 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {needsLogin ? (
        <Button asChild className="h-12 w-full rounded-2xl text-base shadow-glow">
          <Link href={`/login?next=${encodeURIComponent(`/u/${username}`)}`}>Log in to send with your name</Link>
        </Button>
      ) : (
        <Button
          type="submit"
          disabled={!content.trim() || status === "sending" || viewer.state === "loading" || needsCaptcha}
          className="h-12 w-full rounded-2xl text-base shadow-glow"
        >
          {status === "sending" ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
          Send {mode === "anonymous" ? "anonymously" : "with my name"}
        </Button>
      )}

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        {mode === "anonymous"
          ? `${displayName} won't see who you are. To prevent abuse, ASKLY keeps limited hashed technical data for 30 days, so anonymous isn't untraceable. Be kind.`
          : `${displayName} will see your name and profile.`}
      </p>
    </form>
  );
}
