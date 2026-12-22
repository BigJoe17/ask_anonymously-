import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import type { PublicAnswer, PublicProfile, SharedAnswer } from "@/lib/types";

export const profileTag = (username: string) => `profile:${username}`;
export const answersTag = (username: string) => `answers:${username}`;

/**
 * Public profile lookup. Uses a cookie-less client so it can be cached across
 * visitors; invalidated by tag whenever the profile changes.
 */
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  "use cache";
  cacheTag(profileTag(username));
  cacheLife("minutes");

  const { data, error } = await createPublicClient()
    .from("profiles")
    .select(
      "id, username, display_name, bio, avatar_url, accepting_messages, allow_anonymous, allow_identified, show_answers",
    )
    .eq("username", username)
    .maybeSingle();

  if (error) throw new Error(`getPublicProfile failed: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    username: data.username,
    displayName: data.display_name || data.username,
    bio: data.bio,
    avatarUrl: data.avatar_url,
    acceptingMessages: data.accepting_messages,
    allowAnonymous: data.allow_anonymous,
    allowIdentified: data.allow_identified,
    showAnswers: data.show_answers,
  };
}

export async function getPublicAnswers(username: string): Promise<PublicAnswer[]> {
  "use cache";
  cacheTag(answersTag(username));
  cacheLife("minutes");

  const { data, error } = await createPublicClient().rpc("get_public_answers", {
    p_username: username,
    p_limit: 20,
  });
  if (error) throw new Error(`getPublicAnswers failed: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.reply_id,
    question: row.question,
    answer: row.answer,
    answeredAt: row.answered_at,
  }));
}

/** One public answer, for its permalink page and link-preview image. */
export async function getPublicAnswer(username: string, replyId: string): Promise<SharedAnswer | null> {
  "use cache";
  cacheTag(answersTag(username));
  cacheLife("minutes");

  const { data, error } = await createPublicClient().rpc("get_public_answer", {
    p_username: username,
    p_reply_id: replyId,
  });
  if (error) throw new Error(`getPublicAnswer failed: ${error.message}`);
  const row = data?.[0];
  if (!row) return null;

  return {
    id: row.reply_id,
    question: row.question,
    answer: row.answer,
    answeredAt: row.answered_at,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
  };
}

/** Call from route handlers after a change that affects public pages. */
export function invalidatePublicProfile(...usernames: Array<string | null | undefined>) {
  for (const username of usernames) {
    if (!username) continue;
    revalidateTag(profileTag(username), { expire: 0 });
    revalidateTag(answersTag(username), { expire: 0 });
  }
}
