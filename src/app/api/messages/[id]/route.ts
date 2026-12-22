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

/** Mark a message read or unread. */
export const PATCH = handle(async (request: NextRequest, { params }: Ctx) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to manage messages.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", NOT_FOUND);

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = updateMessageSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  // RLS limits this to the recipient; zero rows means not found (or not theirs).
  const { data, error } = await supabase
    .from("messages")
    .update({ is_read: parsed.data.isRead })
    .eq("id", id.data)
    .eq("recipient_id", user.id)
    .select("id, is_read")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return fail("not_found", NOT_FOUND);

  return ok({ id: data.id, isRead: data.is_read });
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
