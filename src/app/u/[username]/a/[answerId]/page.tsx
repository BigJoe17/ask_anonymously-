import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageCircleHeartIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { type AnswerParams, resolveAnswer } from "./resolve";

type Props = { params: AnswerParams };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const answer = await resolveAnswer(params);
  if (!answer) return { title: "Answer not found" };
  const title = answer.prompt
    ? `${answer.displayName} asked: “${truncate(answer.prompt, 80)}”`
    : `${answer.displayName} answered: “${truncate(answer.question, 80)}”`;
  const description = truncate(answer.answer, 160);
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function AnswerPage({ params }: Props) {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <header className="border-b-2 border-border bg-card">
        <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between px-4">
        <Logo />
        <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-16">
        <Suspense fallback={<AnswerSkeleton />}>
          <Answer params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Answer({ params }: Props) {
  const answer = await resolveAnswer(params);
  if (!answer) notFound();

  return (
    <div className="animate-pop space-y-6 pt-4">
      <Link
        href={`/u/${answer.username}`}
        className="nb-press mx-auto flex w-fit items-center gap-3 rounded-full border-2 border-border bg-card py-1 pr-4 pl-1 shadow-nb-sm"
      >
        <UserAvatar name={answer.displayName} src={answer.avatarUrl} className="size-10" />
        <span className="text-left leading-tight">
          <span className="block font-bold">{answer.displayName}</span>
          <span className="block text-sm text-foreground">@{answer.username}</span>
        </span>
      </Link>

      <article className="overflow-hidden rounded-2xl border-2 bg-card shadow-nb-lg">
        {answer.prompt ? (
          <div className="border-b-2 border-[#111] bg-[#111] px-6 py-4 text-white">
            <p className="text-xs font-bold tracking-widest text-white/70 uppercase">{answer.displayName} asked</p>
            <p className="mt-1 font-bold leading-snug break-words">{answer.prompt}</p>
          </div>
        ) : null}
        <p className="bg-askly border-b-2 border-[#111] px-6 py-8 text-center font-display text-xl leading-snug break-words whitespace-pre-line sm:text-2xl">
          {answer.question}
        </p>
        <div className="space-y-3 px-6 py-5">
          <p className="text-lg leading-relaxed font-bold break-words whitespace-pre-line">{answer.answer}</p>
          <time dateTime={answer.answeredAt} className="block text-xs font-medium text-muted-foreground">
            Answered {formatDateTime(answer.answeredAt)}
          </time>
        </div>
      </article>

      <div className="flex flex-col items-center gap-2">
        <Button asChild size="lg" className="h-14 w-full shadow-nb sm:w-auto">
          <Link href={`/u/${answer.username}`}>
            <MessageCircleHeartIcon /> Send @{answer.username} a message
          </Link>
        </Button>
        <Button asChild variant="link">
          <Link href="/signup">Get your own anonymous messages →</Link>
        </Button>
      </div>
    </div>
  );
}

function AnswerSkeleton() {
  return (
    <div className="space-y-6 pt-4" aria-busy="true">
      <Skeleton className="mx-auto h-12 w-48 rounded-full" />
      <Skeleton className="h-56 w-full rounded-2xl" />
      <Skeleton className="mx-auto h-12 w-64 rounded-2xl" />
    </div>
  );
}

function truncate(text: string, max: number) {
  const chars = [...text.replace(/\s+/g, " ").trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}
