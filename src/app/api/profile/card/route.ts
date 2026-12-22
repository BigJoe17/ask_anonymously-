import { fail, handle, rateLimited } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { profileUrl } from "@/lib/env";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { renderInviteCard } from "@/lib/share/answer-card";

/**
 * Your "send me anonymous messages" story poster with a QR code to your
 * profile. Owner-only and rate limited, since rendering is CPU-heavy.
 */
export const GET = handle(async () => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to share your link.");
  if (!(await checkRateLimits([["shareCard", user.id]]))) return rateLimited();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) return fail("not_found", "Profile not found.");

  return await renderInviteCard(
    {
      username: profile.username,
      displayName: profile.display_name || profile.username,
      link: profileUrl(profile.username),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
