import { getSiteUrl, profileUrl } from "@/lib/env";
import { CARD_FORMATS, renderAnswerCard, renderProfileOgCard } from "@/lib/share/answer-card";
import { getPublicProfile } from "@/lib/services/public-profile";
import { usernameSchema } from "@/lib/validation/schemas";

export const alt = "Send me anonymous messages on ASKLY";
export const size = CARD_FORMATS.og;
export const contentType = "image/png";

/** Link preview for /u/[username]: shown by WhatsApp, iMessage, X, Facebook, Discord, Slack… */
export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const parsed = usernameSchema.safeParse(decodeURIComponent((await params).username));
  const profile = parsed.success ? await getPublicProfile(parsed.data) : null;
  if (!profile) {
    return renderAnswerCard({ question: "Ask me anything, anonymously.", username: "askly", link: getSiteUrl() }, "og");
  }
  return renderProfileOgCard({
    username: profile.username,
    displayName: profile.displayName,
    bio: profile.bio,
    link: profileUrl(profile.username),
  });
}
