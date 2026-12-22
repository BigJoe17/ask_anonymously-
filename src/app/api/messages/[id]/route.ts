import type { NextRequest } from "next/server";
import { fail, handle, ok, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { getInboxMessage } from "@/lib/services/inbox";
import { invalidatePublicProfile } from "@/lib/services/public-profile";
import { updateMessageSchema, uuidSchema } from "@/lib/validation/schemas";

type Ctx = { params: Promise<{ id: string }> };

const NOT_FOUND = "Message not found.";

export const GET = handle(async (_request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to view messages.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", NOT_FOUND);

  const message = await getInboxMessage(supabase, user.id, id.data);
  return message ? ok(message) : fail("not_found", NOT_FOUND);
});

/** Mark a message read or unread, archive or restore it, or react to it. */
export const PATCH = handle(async (request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to manage messages.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", NOT_FOUND);

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = updateMessageSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  const { isRead, archived, reaction } = parsed.data;
  const patch: { is_read?: boolean; archived_at?: string | null; reaction?: typeof reaction } = {};
  if (isRead !== undefined) patch.is_read = isRead;
  if (archived !== undefined) patch.archived_at = archived ? new Date().toISOString() : null;
  // Archiving is "done with it": it shouldn't keep counting as unread.
  if (archived === true && isRead === undefined) patch.is_read = true;
  if (reaction !== undefined) patch.reaction = reaction;

  // RLS limits this to the recipient and column grants to these three fields;
  // zero rows means not found (or not theirs).
  const { data, error } = await supabase
    .from("messages")
    .update(patch)
    .eq("id", id.data)
    .eq("recipient_id", user.id)
    .select("id, is_read, archived_at, reaction")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return fail("not_found", NOT_FOUND);

  return ok({ id: data.id, isRead: data.is_read, archivedAt: data.archived_at, reaction: data.reaction });
});

export const DELETE = handle(async (_request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to manage messages.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", NOT_FOUND);

  const { data, error } = await supabase
    .from("messages")
    .delete()
    .eq("id", id.data)
    .eq("recipient_id", user.id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) return fail("not_found", NOT_FOUND);

  // A deleted message may have had a public answer.
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  invalidatePublicProfile(profile?.username);

  return ok({ id: id.data, deleted: true });
});
