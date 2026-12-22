import type { NextRequest } from "next/server";
import { fail, handle, rateLimited } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { profileUrl } from "@/lib/env";
import { activeCampaign, getPrompt } from "@/lib/prompts";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { parseCardTheme, renderInviteCard, renderPromptCard } from "@/lib/share/answer-card";

/**
 * Your "send me anonymous messages" story poster with a QR code to your
 * profile. With `?prompt=<id>` it becomes a poster for that prompt, and its QR
 * code opens your profile on the prompt. `?theme=` picks the background for
 * prompt posters. Owner-only and rate limited, since rendering is CPU-heavy.
 */
export const GET = handle(async (request: NextRequest) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to share your link.");

  const search = request.nextUrl.searchParams;
  const promptId = search.get("prompt");
  const prompt = promptId ? getPrompt(promptId) : null;
  if (promptId && !prompt) return fail("not_found", "Unknown prompt.");

  if (!(await checkRateLimits([["shareCard", user.id]]))) return rateLimited();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) return fail("not_found", "Profile not found.");

  const init = { headers: { "Cache-Control": "private, no-store" } };
  const base = {
    username: profile.username,
    displayName: profile.display_name || profile.username,
    link: profileUrl(profile.username),
  };

  if (prompt) {
    const campaign = activeCampaign();
    const inCampaign = campaign?.promptIds.includes(prompt.id) ?? false;
    return await renderPromptCard(
      {
        ...base,
        link: `${base.link}?p=${prompt.id}`,
        prompt: prompt.text,
        kicker: inCampaign ? campaign!.title : null,
      },
      parseCardTheme(search.get("theme")),
      init,
    );
  }

  return await renderInviteCard(base, init);
});
