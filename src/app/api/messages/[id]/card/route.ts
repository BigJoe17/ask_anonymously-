import type { NextRequest } from "next/server";
import { fail, handle, rateLimited } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { getSiteUrl, profileUrl } from "@/lib/env";
import { parseCardTheme, renderAnswerCard } from "@/lib/share/answer-card";
import { uuidSchema } from "@/lib/validation/schemas";

type Ctx = { params: Promise<{ id: string }> };

/**
 * A story-sized PNG of one of your messages, for sharing to Instagram, TikTok
 * and so on. The prompt the sender was answering (if any) is shown above their
 * message. `?answer=1` adds your reply, `?theme=` picks the background and
 * `?handle=0` leaves your username off. Only the recipient can render it (the
 * lookup goes through RLS), and the sender is never shown.
 */
export const GET = handle(async (request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to share messages.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", "Message not found.");

  if (!(await checkRateLimits([["shareCard", user.id]]))) return rateLimited();

  const [{ data: message, error }, { data: profile }] = await Promise.all([
    supabase
      .from("messages")
      .select("content, prompt, reply:replies ( content )")
      .eq("id", id.data)
      .eq("recipient_id", user.id)
      .maybeSingle(),
    supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!message || !profile) return fail("not_found", "Message not found.");

  const reply = Array.isArray(message.reply) ? message.reply[0] : message.reply;
  const search = request.nextUrl.searchParams;
  const includeAnswer = search.get("answer") === "1";
  const showHandle = search.get("handle") !== "0";

  return await renderAnswerCard(
    {
      prompt: message.prompt ?? null,
      question: message.content,
      answer: includeAnswer ? (reply?.content ?? null) : null,
      username: showHandle ? profile.username : null,
      link: showHandle ? profileUrl(profile.username) : getSiteUrl(),
    },
    "story",
    { headers: { "Cache-Control": "private, no-store" } },
    parseCardTheme(search.get("theme")),
  );
});
