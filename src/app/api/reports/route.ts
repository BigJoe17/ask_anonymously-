import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { blockSenderOfMessage } from "@/lib/services/blocks";
import { createReportSchema } from "@/lib/validation/schemas";

/** Report a message you received, optionally blocking its sender too. */
export const POST = handle(async (request: NextRequest) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to report messages.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = createReportSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);
  const { messageId, reason, details, blockSender } = parsed.data;

  if (!(await checkRateLimits([["report", user.id]]))) return rateLimited();

  // RLS only permits reports on messages in the reporter's own inbox.
  const { error } = await supabase
    .from("reports")
    .insert({ message_id: messageId, reporter_id: user.id, reason, details });

  let alreadyReported = false;
  if (error) {
    if (error.code === "23505") alreadyReported = true;
    else if (error.code === "42501" || error.code === "P0002") return fail("not_found", "Message not found.");
    else throw new Error(error.message);
  }

  let blocked = false;
  if (blockSender) {
    const outcome = await blockSenderOfMessage(user.id, messageId);
    blocked = outcome.ok;
  }

  return ok({ reported: true, alreadyReported, blocked }, { status: alreadyReported ? 200 : 201 });
});
