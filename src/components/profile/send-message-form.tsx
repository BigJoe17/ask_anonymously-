"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, Loader2Icon, SendIcon, SparklesIcon, UserRoundIcon, VenetianMaskIcon, XIcon } from "lucide-react";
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
  /** The prompt this link was shared with (resolved on the server). */
  prompt?: { id: string; text: string } | null;
  /** Questions the visitor can choose to answer (resolved on the server). */
  choices?: Array<{ id: string; text: string }>;
};

type Viewer = { state: "loading" } | { state: "anonymous" } | { state: "signed-in"; userId: string };

export function SendMessageForm({
  username,
  displayName,
  allowAnonymous,
  allowIdentified,
  turnstileSiteKey,
  prompt: initialPrompt = null,
  choices = [],
}: Props) {
  const [prompt, setPrompt] = useState(initialPrompt);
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
      json: { username, content, mode, website, captchaToken: captchaToken ?? undefined, promptId: prompt?.id },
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
      <div className="animate-pop space-y-5 rounded-2xl border-2 bg-card p-8 text-center shadow-nb-lg" role="status">
        <span className="mx-auto grid size-16 place-items-center rounded-full border-2 border-[#111] bg-mint text-[#111] shadow-nb-sm">
          <CheckIcon className="size-8" strokeWidth={3} />
        </span>
        <div>
          <h2 className="font-display text-2xl uppercase">Sent!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "anonymous"
              ? `Your message is on its way to ${displayName}. They won't see who sent it.`
              : `Your message is on its way to ${displayName}, with your name on it.`}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button
            variant="outline"
            onClick={() => {
              setStatus("idle");
              // Back to the question list, so the next message can answer another one.
              if (choices.length) setPrompt(null);
            }}
          >
            Send another
          </Button>
          {viewer.state !== "signed-in" ? (
            <Button asChild>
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
        <div role="radiogroup" aria-label="How to send" className="grid grid-cols-2 gap-3">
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
                "flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-border text-sm font-bold transition-[transform,box-shadow]",
                mode === opt.value
                  ? "bg-secondary text-[#111] shadow-nb-sm"
                  : "bg-card text-foreground hover:translate-x-px hover:translate-y-px",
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

      {!prompt && choices.length ? (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-bold">Pick a question to answer</legend>
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setPrompt(c);
                setError(null);
                document.getElementById("message")?.focus();
              }}
              className="nb-press flex w-full items-center gap-2.5 rounded-xl border-2 border-border bg-card px-3.5 py-3 text-left text-sm font-bold shadow-nb-sm"
            >
              <SparklesIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex-1">{c.text}</span>
            </button>
          ))}
          <p className="pt-1 text-center text-xs font-medium text-muted-foreground">…or write your own message below</p>
        </fieldset>
      ) : null}

      <div className="relative overflow-hidden rounded-2xl border-2 border-border bg-card shadow-nb-lg">
        {prompt ? (
          <div className="flex items-start gap-2 border-b-2 border-border bg-secondary px-4 py-3 text-[#111]">
            <SparklesIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p id="message-prompt" className="flex-1 font-display text-base leading-snug">
              {prompt.text}
            </p>
            <button
              type="button"
              onClick={() => setPrompt(null)}
              className="-m-1 grid size-7 shrink-0 place-items-center rounded-full hover:bg-black/10"
              aria-label={choices.length ? "Pick a different question" : "Send a different message instead"}
              title={choices.length ? "Pick a different question" : "Send a different message instead"}
            >
              <XIcon className="size-4" />
            </button>
          </div>
        ) : null}
        <label htmlFor="message" className="sr-only">
          {prompt ? `Your answer to: ${prompt.text}` : "Your message"}
        </label>
        <Textarea
          id="message"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={LIMITS.messageMax}
          rows={5}
          placeholder={
            prompt ? "Your answer…" : mode === "anonymous" ? "Send me an anonymous message…" : "Say something…"
          }
          className="min-h-36 resize-none rounded-none border-0 bg-transparent px-5 pt-5 pb-9 text-lg font-medium shadow-none focus-visible:translate-0 focus-visible:shadow-none"
          required
        />
        <span className={cn("absolute right-4 bottom-3 text-xs font-bold tabular-nums text-muted-foreground", remaining < 40 && "text-destructive")}>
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
        <p role="alert" className="rounded-xl border-2 border-[#111] bg-[#ffb4a8] px-3.5 py-2.5 text-sm font-bold text-[#111]">
          {error}
        </p>
      ) : null}

      {needsLogin ? (
        <Button asChild className="h-14 w-full text-base shadow-nb">
          <Link href={`/login?next=${encodeURIComponent(`/u/${username}${prompt ? `?p=${prompt.id}` : ""}`)}`}>Log in to send with your name</Link>
        </Button>
      ) : (
        <Button
          type="submit"
          disabled={!content.trim() || status === "sending" || viewer.state === "loading" || needsCaptcha}
          className="h-14 w-full border-border bg-foreground font-display text-lg text-background uppercase shadow-[4px_4px_0_var(--primary)] hover:shadow-[2px_2px_0_var(--primary)]"
        >
          {status === "sending" ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
          Send {mode === "anonymous" ? "anonymously" : "with my name"}
        </Button>
      )}

      <p className="text-center text-xs leading-relaxed font-medium text-muted-foreground">
        {mode === "anonymous"
          ? `${displayName} won't see who you are. To prevent abuse, ASKLY keeps limited hashed technical data for 30 days, so anonymous isn't untraceable. Be kind.`
          : `${displayName} will see your name and profile.`}
      </p>
    </form>
  );
}
