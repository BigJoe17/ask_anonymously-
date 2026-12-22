import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { invalidatePublicProfile } from "@/lib/services/public-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteAccountSchema } from "@/lib/validation/schemas";

/** Permanently delete the signed-in user's account and inbox. */
export const DELETE = handle(async (request: NextRequest) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in first.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = deleteAccountSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  if (!(await checkRateLimits([["accountDelete", user.id]]))) return rateLimited();

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).single();
  if (!profile || parsed.data.confirmUsername !== profile.username) {
    return fail("validation_error", "Type your username exactly to confirm.", {
      fields: { confirmUsername: ["Doesn't match your username."] },
    });
  }

  const admin = createAdminClient();

  // Remove avatar files first (storage objects are not covered by FK cascades).
  const { data: files } = await admin.storage.from("avatars").list(user.id, { limit: 100 });
  if (files?.length) {
    await admin.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));
  }

  // Cascades to profile, messages, replies, blocks and notifications.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new Error(`deleteUser failed: ${error.message}`);

  await supabase.auth.signOut();
  invalidatePublicProfile(profile.username);

  return ok({ deleted: true });
});
