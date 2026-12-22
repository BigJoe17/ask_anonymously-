import Link from "next/link";
import {
  ArrowRightIcon,
  BellRingIcon,
  EyeOffIcon,
  FlagIcon,
  Link2Icon,
  MessageCircleHeartIcon,
  MoonStarIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserRoundCheckIcon,
} from "lucide-react";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    icon: SparklesIcon,
    title: "Claim your username",
    body: "Sign up in seconds and pick a handle. Your personal link is ready instantly.",
  },
  {
    icon: Link2Icon,
    title: "Share your link",
    body: "Drop askly/u/you in your bio, story or group chat and invite honest questions.",
  },
  {
    icon: MessageCircleHeartIcon,
    title: "Read, reply, repeat",
    body: "Messages land in your private inbox in real time. Answer the best ones publicly.",
  },
];

const FEATURES = [
  {
    icon: EyeOffIcon,
    title: "Anonymous or named",
    body: "Senders choose. Anonymous messages never show who sent them; named ones show a verified profile.",
  },
  {
    icon: BellRingIcon,
    title: "Live inbox",
    body: "New messages appear the moment they're sent, with unread badges that keep up on their own.",
  },
  {
    icon: UserRoundCheckIcon,
    title: "Share your answers",
    body: "Replies stay private. Turn your favourite answers into story cards and share them wherever you like.",
  },
  {
    icon: FlagIcon,
    title: "Report & block",
    body: "One tap to report abuse or block a sender. Blocked senders aren't told, and their messages never arrive.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Built-in protection",
    body: "Rate limits, spam filters and bot checks keep floods and trolls out of your inbox.",
  },
  {
    icon: MoonStarIcon,
    title: "Gorgeous everywhere",
    body: "Designed for your phone first, lovely on desktop, with a dark mode made for late-night chats.",
  },
];

const TILE_COLORS = ["bg-primary", "bg-secondary", "bg-blush", "bg-mint"] as const;

function PreviewCard({
  label,
  text,
  className,
  style,
}: {
  label: string;
  text: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={style}
      className={`animate-float rounded-2xl border-2 border-[#111] bg-white p-4 text-[#111] shadow-nb-lg ${className ?? ""}`}
    >
      <p className="mb-1.5 text-[11px] font-bold tracking-wider uppercase">{label}</p>
      <p className="text-[15px] leading-snug font-bold">{text}</p>
    </div>
  );
}

const MARQUEE = ["ask anything", "say anything", "stay anonymous", "reply publicly", "block trolls", "share to stories"];

export default function LandingPage() {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 md:pt-20 lg:grid-cols-[1.15fr_1fr]">
          <div className="animate-pop space-y-7 text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-3 py-1 text-xs font-bold shadow-nb-sm">
              <SparklesIcon className="size-3.5" /> Anonymous messages, done safely
            </span>
            <h1 className="font-display text-5xl leading-[1.02] uppercase sm:text-6xl lg:text-7xl">
              Ask anything.
              <br />
              <span className="text-askly">Say anything.</span>
            </h1>
            <p className="mx-auto max-w-xl text-lg font-medium text-muted-foreground lg:mx-0">
              Get your own link, share it anywhere, and receive honest questions and kind words, anonymously or by
              name, in a private inbox only you can see.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row lg:justify-start">
              <Button asChild size="lg" className="h-14 w-full px-7 text-base shadow-nb sm:w-auto">
                <Link href="/signup">
                  Create your free link <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-14 w-full px-7 text-base shadow-nb sm:w-auto">
                <Link href="/login">I have an account</Link>
              </Button>
            </div>
            <p className="text-xs font-bold">Free forever · No app to install · Works on any device</p>
          </div>

          {/* Illustrative preview (example content, not real messages) */}
          <div aria-hidden className="relative mx-auto h-[470px] w-full max-w-md select-none">
            <div className="bg-askly absolute inset-x-6 top-12 bottom-12 flex flex-col items-center justify-center rounded-[2rem] border-2 border-[#111] px-10 py-8 text-center shadow-nb-xl">
              <div className="mb-4 grid size-16 place-items-center rounded-full border-2 border-[#111] bg-secondary shadow-nb-sm">
                <EyeOffIcon className="size-7" />
              </div>
              <p className="font-display text-2xl leading-tight uppercase">send me anonymous messages!</p>
              <p className="mt-3 rounded-full border-2 border-[#111] bg-white px-3 py-1 text-sm font-bold">
                askly/u/yourname
              </p>
            </div>
            <PreviewCard
              label="Anonymous"
              text="what's a song you'd never skip?"
              className="absolute top-0 -left-2 w-52 sm:-left-8"
              style={{ "--r": "-4deg" } as React.CSSProperties}
            />
            <PreviewCard
              label="Anonymous"
              text="your presentation today was honestly so good"
              className="absolute -right-2 bottom-0 w-52 bg-secondary! [animation-delay:1.5s] sm:-right-10"
              style={{ "--r": "3deg" } as React.CSSProperties}
            />
            <PreviewCard
              label="From @sam"
              text="coffee this week?"
              className="absolute top-2 -right-2 w-40 bg-blush! [animation-delay:3s] sm:-right-6"
              style={{ "--r": "-2deg" } as React.CSSProperties}
            />
          </div>
        </section>

        {/* Marquee band */}
        <div aria-hidden className="overflow-hidden border-y-2 border-border bg-[#111] py-3 text-[#fff4e0]">
          <div className="flex w-max animate-[marquee_28s_linear_infinite] gap-8 font-display text-lg uppercase">
            {[...MARQUEE, ...MARQUEE, ...MARQUEE].map((word, i) => (
              <span key={i} className="flex items-center gap-8">
                {word} <span className="text-secondary">✦</span>
              </span>
            ))}
          </div>
        </div>

        {/* How it works */}
        <section id="how" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="inline-block rounded-full border-2 border-border bg-secondary px-3 py-0.5 text-sm font-bold text-[#111]">
                How it works
              </p>
              <h2 className="font-display mt-4 text-3xl uppercase sm:text-4xl">Three steps to your first message</h2>
            </div>
            <ol className="grid gap-6 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="relative rounded-2xl border-2 border-border bg-card p-6 shadow-nb-lg">
                  <span className="absolute top-5 right-6 font-display text-5xl text-foreground/15">{i + 1}</span>
                  <span
                    className={`mb-5 grid size-12 place-items-center rounded-xl border-2 border-[#111] text-[#111] ${TILE_COLORS[i % TILE_COLORS.length]}`}
                  >
                    <step.icon className="size-5" />
                  </span>
                  <h3 className="text-lg">{step.title}</h3>
                  <p className="mt-2 text-sm font-medium text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section className="border-y-2 border-border bg-card">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="inline-block rounded-full border-2 border-border bg-blush px-3 py-0.5 text-sm font-bold text-[#111]">
                Features
              </p>
              <h2 className="font-display mt-4 text-3xl uppercase sm:text-4xl">
                Everything you need, nothing you don&apos;t
              </h2>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <div key={f.title} className="nb-press rounded-2xl border-2 border-border bg-background p-6 shadow-nb">
                  <span
                    className={`mb-4 grid size-12 place-items-center rounded-xl border-2 border-[#111] text-[#111] ${TILE_COLORS[(i + 1) % TILE_COLORS.length]}`}
                  >
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="text-base">{f.title}</h3>
                  <p className="mt-1.5 text-sm font-medium text-muted-foreground">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety */}
        <section id="safety" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <div className="grid gap-8 rounded-[1.75rem] border-2 border-[#111] bg-mint p-8 text-[#111] shadow-nb-xl md:grid-cols-[auto_1fr] md:p-12">
            <span className="grid size-16 place-items-center rounded-2xl border-2 border-[#111] bg-white shadow-nb-sm">
              <ShieldCheckIcon className="size-8" />
            </span>
            <div className="space-y-4">
              <h2 className="font-display text-2xl uppercase sm:text-3xl">Anonymous doesn&apos;t mean lawless</h2>
              <p className="font-medium">
                Recipients never see who sent an anonymous message. To stop harassment, ASKLY keeps a small amount
                of protected, hashed technical data (never your raw IP address) for 30 days. It&apos;s used only to
                enforce blocks, rate limits and reports, and recipients can never see it. Anonymous messages are
                private, but not untraceable if they break the rules.
              </p>
              <ul className="grid gap-3 text-sm font-bold sm:grid-cols-2">
                {[
                  "Report any message in one tap",
                  "Block senders silently",
                  "Pause your inbox anytime",
                  "Turn off anonymous messages if you prefer",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5 rounded-xl border-2 border-[#111] bg-white px-3 py-2">
                    <span className="size-2.5 shrink-0 rounded-full border-2 border-[#111] bg-secondary" /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <div className="bg-askly relative overflow-hidden rounded-[1.75rem] border-2 border-[#111] px-8 py-14 text-center shadow-nb-xl">
            <h2 className="font-display text-3xl uppercase sm:text-5xl">Your link is waiting.</h2>
            <p className="mx-auto mt-3 max-w-md font-bold">
              Find out what people really want to ask you. It takes less than a minute.
            </p>
            <Button asChild size="lg" className="mt-8 h-14 border-[#111] bg-[#111] px-8 text-base text-[#fff4e0] shadow-[4px_4px_0_var(--secondary)]">
              <Link href="/signup">
                Get started <ArrowRightIcon className="size-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
