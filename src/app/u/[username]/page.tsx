import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MessageCircleOffIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SendMessageForm } from "@/components/profile/send-message-form";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getTurnstileSiteKey } from "@/lib/env";
import { getPublicAnswers, getPublicProfile } from "@/lib/services/public-profile";
import { usernameSchema } from "@/lib/validation/schemas";

type Props = { params: Promise<{ username: string }> };

const ANSWER_COLORS = ["bg-secondary", "bg-blush", "bg-primary", "bg-mint"] as const;

async function resolveProfile(params: Props["params"]) {
  const parsed = usernameSchema.safeParse(decodeURIComponent((await params).username));
  if (!parsed.success) return null;
  return getPublicProfile(parsed.data);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await resolveProfile(params);
  if (!profile) return { title: "Profile not found" };
  const title = `Send ${profile.displayName} an anonymous message`;
  const description = profile.bio || `Ask @${profile.username} anything on ASKLY.`;
  return {
    title,
    description,
    // The image comes from ./opengraph-image.tsx (designed card with a QR code).
    openGraph: { title, description, type: "profile" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function PublicProfilePage({ params }: Props) {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col">
      <header className="border-b-2 border-border bg-card">
        <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between px-4">
        <Logo />
        <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-16">
        <Suspense fallback={<ProfileSkeleton />}>
          <Profile params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Profile({ params }: Props) {
  const profile = await resolveProfile(params);
  if (!profile) notFound();
  const answers = profile.showAnswers ? await getPublicAnswers(profile.username) : [];
  const canReceive = profile.acceptingMessages && (profile.allowAnonymous || profile.allowIdentified);

  return (
    <div className="animate-pop space-y-8">
      <section className="flex flex-col items-center pt-4 text-center">
        <div className="rounded-full shadow-nb-lg">
          <UserAvatar name={profile.displayName} src={profile.avatarUrl} className="size-24 text-3xl" />
        </div>
        <h1 className="font-display mt-5 text-3xl">{profile.displayName}</h1>
        <p className="mt-1 rounded-full border-2 border-border bg-card px-3 py-0.5 text-sm font-bold">@{profile.username}</p>
        {profile.bio ? <p className="mt-3 max-w-sm text-sm font-medium whitespace-pre-line text-muted-foreground">{profile.bio}</p> : null}
      </section>

      {canReceive ? (
        <SendMessageForm
          username={profile.username}
          displayName={profile.displayName}
          allowAnonymous={profile.allowAnonymous}
          allowIdentified={profile.allowIdentified}
          turnstileSiteKey={getTurnstileSiteKey()}
        />
      ) : (
        <div className="rounded-2xl border-2 border-dashed bg-card p-8 text-center">
          <MessageCircleOffIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-bold">{profile.displayName} isn&apos;t accepting messages right now</p>
          <p className="mt-1 text-sm text-muted-foreground">Check back later.</p>
        </div>
      )}

      {answers.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-lg uppercase">Answers</h2>
          <ul className="grid gap-4">
            {answers.map((a, i) => (
              <li key={a.id}>
                <Link
                  href={`/u/${profile.username}/a/${a.id}`}
                  className="nb-press block overflow-hidden rounded-2xl border-2 bg-card shadow-nb outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <p className={`border-b-2 border-border px-5 py-4 font-bold break-words whitespace-pre-line text-[#111] ${ANSWER_COLORS[i % ANSWER_COLORS.length]}`}>
                    {a.question}
                  </p>
                  <p className="px-5 py-4 text-[15px] font-medium break-words whitespace-pre-line">{a.answer}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="text-center">
        <Button asChild variant="link">
          <Link href="/signup">Get your own anonymous messages →</Link>
        </Button>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-8 pt-4" aria-busy="true">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="size-26 rounded-full" />
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-12 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}
