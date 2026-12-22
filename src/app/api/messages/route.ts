import type { NextRequest } from "next/server";
import { fail, handle, ok, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { listInbox } from "@/lib/services/inbox";
import { sendMessage } from "@/lib/services/send-message";
import { listMessagesSchema, sendMessageSchema } from "@/lib/validation/schemas";

/** Send a message to a user, anonymously or with your identity. */
export const POST = handle(async (request: NextRequest) => {
  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");

  const parsed = sendMessageSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  const outcome = await sendMessage(parsed.data, request.headers);
  if (!outcome.ok) {
    return outcome.code === "rate_limited"
      ? fail("rate_limited", outcome.message, { headers: { "Retry-After": "60" } })
      : fail(outcome.code, outcome.message);
  }
  return ok({ sent: true }, { status: 201 });
});

/** List the signed-in user's inbox. */
export const GET = handle(async (request: NextRequest) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to view your inbox.");

  const parsed = listMessagesSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return validationFailed(parsed.error);

  const result = await listInbox(supabase, user.id, parsed.data);
  return ok(result);
});
