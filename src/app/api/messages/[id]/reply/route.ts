import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { checkSpam } from "@/lib/security/spam";
import { invalidatePublicProfile } from "@/lib/services/public-profile";
import { replySchema, uuidSchema } from "@/lib/validation/schemas";

type Ctx = { params: Promise<{ id: string }> };

/** Reply to (or edit your reply to) a message you received. */
export const POST = handle(async (request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to reply.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", "Message not found.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = replySchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  const spam = checkSpam(parsed.data.content);
  if (spam.spam) return fail("bad_request", spam.reason);

  if (!(await checkRateLimits([["reply", user.id]]))) return rateLimited();

  // Authorisation: the message must be in this user's inbox (RLS enforces the same).
  const { data: message, error: lookupError } = await supabase
    .from("messages")
    .select("id")
    .eq("id", id.data)
    .eq("recipient_id", user.id)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);
  if (!message) return fail("not_found", "Message not found.");

  // Update-then-insert rather than upsert: an upsert's DO UPDATE also sets
  // message_id and user_id, and clients may only update content/is_public, so
  // Postgres rejects it with "permission denied" before even trying to insert.
  const fields = { content: parsed.data.content, is_public: parsed.data.isPublic };
  const columns = "id, content, is_public, created_at, updated_at";
  const update = () =>
    supabase.from("replies").update(fields).eq("message_id", message.id).eq("user_id", user.id).select(columns).maybeSingle();

  let { data: reply, error } = await update();
  if (!error && !reply) {
    ({ data: reply, error } = await supabase
      .from("replies")
      .insert({ message_id: message.id, user_id: user.id, ...fields })
      .select(columns)
      .single());
    // Lost a race with a concurrent first reply (double-click): update that one instead.
    if (error?.code === "23505") ({ data: reply, error } = await update());
  }
  if (error) {
    if (error.code === "42501") return fail("forbidden", "You can only reply to messages you received.");
    throw new Error(error.message);
  }
  if (!reply) throw new Error("Reply was not saved.");

  // Mark as read when answered.
  await supabase.from("messages").update({ is_read: true }).eq("id", message.id).eq("recipient_id", user.id);

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  invalidatePublicProfile(profile?.username);

  return ok(
    {
      id: reply.id,
      content: reply.content,
      isPublic: reply.is_public,
      createdAt: reply.created_at,
      updatedAt: reply.updated_at,
    },
    { status: 201 },
  );
});

/** Remove your reply. */
export const DELETE = handle(async (_request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to manage replies.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", "Reply not found.");

  const { data, error } = await supabase
    .from("replies")
    .delete()
    .eq("message_id", id.data)
    .eq("user_id", user.id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) return fail("not_found", "Reply not found.");

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  invalidatePublicProfile(profile?.username);
  return ok({ deleted: true });
});
