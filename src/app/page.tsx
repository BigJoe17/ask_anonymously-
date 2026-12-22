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
    title: "Public answers",
    body: "Reply privately or share your answer on your profile so friends see what you said.",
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
      className={`animate-float rounded-3xl border border-white/40 bg-card/90 p-4 shadow-soft backdrop-blur dark:border-white/10 ${className ?? ""}`}
    >
      <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-primary uppercase">{label}</p>
      <p className="text-sm leading-snug font-medium">{text}</p>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 md:pt-24 lg:grid-cols-[1.15fr_1fr]">
          <div className="animate-pop space-y-7 text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-3 py-1 text-xs font-medium text-primary">
              <SparklesIcon className="size-3.5" /> Anonymous messages, done safely
            </span>
            <h1 className="font-display text-5xl leading-[1.02] font-extrabold sm:text-6xl lg:text-7xl">
              Ask anything.
              <br />
              <span className="text-askly">Say anything.</span>
            </h1>
            <p className="mx-auto max-w-xl text-lg text-muted-foreground lg:mx-0">
              Get your own link, share it anywhere, and receive honest questions and kind words, anonymously or by
              name, in a private inbox only you can see.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
              <Button asChild size="lg" className="h-12 w-full rounded-full px-7 text-base shadow-glow sm:w-auto">
                <Link href="/signup">
                  Create your free link <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 w-full rounded-full px-7 text-base sm:w-auto">
                <Link href="/login">I have an account</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Free forever · No app to install · Works on any device</p>
          </div>

          {/* Illustrative preview (example content, not real messages) */}
          <div aria-hidden className="relative mx-auto h-[420px] w-full max-w-md select-none">
            <div className="bg-askly absolute inset-x-6 top-10 bottom-10 rounded-[2.5rem] opacity-90 shadow-glow" />
            <div className="absolute inset-x-6 top-10 bottom-10 flex flex-col items-center justify-center rounded-[2.5rem] p-8 text-center text-white">
              <div className="mb-3 grid size-16 place-items-center rounded-full bg-white/20 text-2xl font-bold backdrop-blur">
                <EyeOffIcon className="size-7" />
              </div>
              <p className="font-display text-2xl font-bold">send me anonymous messages!</p>
              <p className="mt-2 text-sm text-white/80">askly/u/yourname</p>
            </div>
            <PreviewCard
              label="Anonymous"
              text="what's a song you'd never skip? 🎧"
              className="absolute top-0 -left-2 w-56 sm:-left-8"
              style={{ "--r": "-4deg" } as React.CSSProperties}
            />
            <PreviewCard
              label="Anonymous"
              text="your presentation today was honestly so good"
              className="absolute top-40 -right-2 w-52 [animation-delay:1.5s] sm:-right-10"
              style={{ "--r": "3deg" } as React.CSSProperties}
            />
            <PreviewCard
              label="From @sam"
              text="coffee this week? ☕️"
              className="absolute bottom-0 left-6 w-48 [animation-delay:3s]"
              style={{ "--r": "-2deg" } as React.CSSProperties}
            />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-y border-border/60 bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="text-sm font-semibold text-primary">How it works</p>
              <h2 className="font-display mt-2 text-3xl font-bold sm:text-4xl">Three steps to your first message</h2>
            </div>
            <ol className="grid gap-5 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="relative rounded-3xl border bg-card p-6 shadow-soft">
                  <span className="absolute top-6 right-6 font-display text-5xl font-extrabold text-primary/10">
                    {i + 1}
                  </span>
                  <span className="mb-5 grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <step.icon className="size-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-sm font-semibold text-primary">Features</p>
            <h2 className="font-display mt-2 text-3xl font-bold sm:text-4xl">Everything you need, nothing you don&apos;t</h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="group rounded-3xl border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-soft"
              >
                <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-linear-to-br from-primary/15 to-blush/20 text-primary transition-transform group-hover:scale-105">
                  <f.icon className="size-5" />
                </span>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Safety */}
        <section id="safety" className="scroll-mt-20 mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-8 rounded-[2rem] border bg-card p-8 shadow-soft md:grid-cols-[auto_1fr] md:p-12">
            <span className="grid size-14 place-items-center rounded-2xl bg-success/15 text-success">
              <ShieldCheckIcon className="size-7" />
            </span>
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold sm:text-3xl">Anonymous doesn&apos;t mean lawless</h2>
              <p className="text-muted-foreground">
                Recipients never see who sent an anonymous message. To stop harassment, ASKLY keeps a small amount
                of protected, hashed technical data (never your raw IP address) for 30 days. It&apos;s used only to
                enforce blocks, rate limits and reports, and recipients can never see it. Anonymous messages are
                private, but not untraceable if they break the rules.
              </p>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {[
                  "Report any message in one tap",
                  "Block senders silently",
                  "Pause your inbox anytime",
                  "Turn off anonymous messages if you prefer",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-primary" /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <div className="bg-askly relative overflow-hidden rounded-[2rem] px-8 py-14 text-center text-white shadow-glow">
            <div className="pointer-events-none absolute -top-20 -right-10 size-64 rounded-full bg-white/15 blur-3xl" />
            <h2 className="font-display text-3xl font-bold sm:text-4xl">Your link is waiting.</h2>
            <p className="mx-auto mt-3 max-w-md text-white/85">
              Find out what people really want to ask you. It takes less than a minute.
            </p>
            <Button asChild size="lg" variant="secondary" className="mt-8 h-12 rounded-full px-8 text-base text-primary">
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
