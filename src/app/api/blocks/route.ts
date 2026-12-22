import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { blockSenderOfMessage } from "@/lib/services/blocks";
import { createBlockSchema } from "@/lib/validation/schemas";

/** Block the sender of a message you received. */
export const POST = handle(async (request: NextRequest) => {
  const { user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to block senders.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = createBlockSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  if (!(await checkRateLimits([["block", user.id]]))) return rateLimited();

  const outcome = await blockSenderOfMessage(user.id, parsed.data.messageId);
  if (!outcome.ok) return fail(outcome.code, outcome.message);
  return ok({ blocked: true, alreadyBlocked: outcome.alreadyBlocked }, { status: 201 });
});

/** List your blocks (the hidden identifier is never returned). */
export const GET = handle(async () => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to view blocks.");

  const { data, error } = await supabase
    .from("blocks")
    .select("id, label, blocked_user_id, created_at")
    .eq("blocker_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return ok(
    (data ?? []).map((b) => ({ id: b.id, label: b.label, isAccount: Boolean(b.blocked_user_id), createdAt: b.created_at })),
  );
});
