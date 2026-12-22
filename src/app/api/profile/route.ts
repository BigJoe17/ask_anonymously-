import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { getPublicEnv } from "@/lib/env";
import { getPrompt } from "@/lib/prompts";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { invalidatePublicProfile } from "@/lib/services/public-profile";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { updateProfileSchema } from "@/lib/validation/schemas";

/** Update the signed-in user's profile and privacy preferences. */
export const PATCH = handle(async (request: NextRequest) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to update your profile.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = updateProfileSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);
  const input = parsed.data;

  if (input.avatarUrl) {
    const prefix = `${getPublicEnv().supabaseUrl}/storage/v1/object/public/avatars/${user.id}/`;
    if (!input.avatarUrl.startsWith(prefix)) {
      return fail("validation_error", "Upload your avatar through ASKLY.", { fields: { avatarUrl: ["Invalid avatar."] } });
    }
  }

  if (input.featuredPrompts?.some((id) => !getPrompt(id))) {
    return fail("validation_error", "One of those questions doesn't exist.", {
      fields: { featuredPrompts: ["Unknown prompt."] },
    });
  }

  // Independent lookups run together so a toggle saves in one round trip.
  const [allowed, { data: current, error: currentError }] = await Promise.all([
    checkRateLimits([["profileUpdate", user.id]]),
    supabase.from("profiles").select("username").eq("id", user.id).single(),
  ]);
  if (!allowed) return rateLimited();
  if (currentError) throw new Error(currentError.message);

  if (input.username && input.username !== current.username) {
    const { data: taken } = await supabase.from("profiles").select("id").eq("username", input.username).maybeSingle();
    if (taken) {
      return fail("conflict", "That username is taken.", { fields: { username: ["That username is taken."] } });
    }
  }

  const update: TablesUpdate<"profiles"> = {};
  if (input.username !== undefined) update.username = input.username;
  if (input.displayName !== undefined) update.display_name = input.displayName;
  if (input.bio !== undefined) update.bio = input.bio;
  if (input.avatarUrl !== undefined) update.avatar_url = input.avatarUrl;
  if (input.acceptingMessages !== undefined) update.accepting_messages = input.acceptingMessages;
  if (input.allowAnonymous !== undefined) update.allow_anonymous = input.allowAnonymous;
  if (input.allowIdentified !== undefined) update.allow_identified = input.allowIdentified;
  if (input.showAnswers !== undefined) update.show_answers = input.showAnswers;
  if (input.featuredPrompts !== undefined) update.featured_prompts = input.featuredPrompts;

  const { data: profile, error } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", user.id)
    .select(
      "username, display_name, bio, avatar_url, accepting_messages, allow_anonymous, allow_identified, show_answers, featured_prompts",
    )
    .single();

  if (error) {
    if (error.code === "23505") {
      return fail("conflict", "That username is taken.", { fields: { username: ["That username is taken."] } });
    }
    if (error.code === "23514") return fail("validation_error", "Some of those values aren't allowed.");
    throw new Error(error.message);
  }

  invalidatePublicProfile(current.username, profile.username);

  return ok({
    username: profile.username,
    displayName: profile.display_name,
    bio: profile.bio,
    avatarUrl: profile.avatar_url,
    acceptingMessages: profile.accepting_messages,
    allowAnonymous: profile.allow_anonymous,
    allowIdentified: profile.allow_identified,
    showAnswers: profile.show_answers,
    featuredPrompts: profile.featured_prompts,
  });
});
