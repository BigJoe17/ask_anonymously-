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
      <header className="mx-auto flex h-16 w-full max-w-xl items-center justify-between px-4">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-16">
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
        <div className="bg-askly rounded-full p-1 shadow-glow">
          <UserAvatar name={profile.displayName} src={profile.avatarUrl} className="size-24 ring-4 ring-background" />
        </div>
        <h1 className="font-display mt-4 text-3xl font-bold">{profile.displayName}</h1>
        <p className="text-sm font-medium text-primary">@{profile.username}</p>
        {profile.bio ? <p className="mt-3 max-w-sm text-sm text-muted-foreground whitespace-pre-line">{profile.bio}</p> : null}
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
        <div className="rounded-3xl border border-dashed bg-card/70 p-8 text-center">
          <MessageCircleOffIcon className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">{profile.displayName} isn&apos;t accepting messages right now</p>
          <p className="mt-1 text-sm text-muted-foreground">Check back later.</p>
        </div>
      )}

      {answers.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-center text-sm font-semibold tracking-wide text-muted-foreground uppercase">Answers</h2>
          <ul className="grid gap-3">
            {answers.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/u/${profile.username}/a/${a.id}`}
                  className="block overflow-hidden rounded-3xl border bg-card shadow-soft transition-all outline-none hover:-translate-y-0.5 hover:border-primary/30 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <p className="bg-askly px-5 py-4 font-medium text-white break-words whitespace-pre-line">{a.question}</p>
                  <p className="px-5 py-4 text-sm break-words whitespace-pre-line">{a.answer}</p>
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
      <Skeleton className="h-40 w-full rounded-3xl" />
    </div>
  );
}
