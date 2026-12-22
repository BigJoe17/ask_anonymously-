import type { NextRequest } from "next/server";
import { fail, handle, ok, rateLimited, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { checkRateLimits } from "@/lib/security/rate-limit";
import { getVapidConfig } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushSubscriptionSchema, pushUnsubscribeSchema } from "@/lib/validation/schemas";

/**
 * Turn new-message notifications on for this browser. The owner is always the
 * verified session user; an endpoint already saved for another account (shared
 * device) moves to the current one.
 */
export const POST = handle(async (request: NextRequest) => {
  const { user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to turn on notifications.");
  if (!getVapidConfig()) return fail("bad_request", "Notifications aren't set up on this server yet.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = pushSubscriptionSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  if (!(await checkRateLimits([["pushSubscription", user.id]]))) return rateLimited();

  const { endpoint, keys } = parsed.data;
  const { error } = await createAdminClient()
    .from("push_subscriptions")
    .upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
      { onConflict: "endpoint" },
    );
  if (error) throw new Error(`push subscribe failed: ${error.message}`);
  return ok({ subscribed: true }, { status: 201 });
});

/** Turn notifications off for this browser. Only removes your own subscription. */
export const DELETE = handle(async (request: NextRequest) => {
  const { user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to change notifications.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = pushUnsubscribeSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  if (!(await checkRateLimits([["pushSubscription", user.id]]))) return rateLimited();

  const { error } = await createAdminClient()
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint)
    .eq("user_id", user.id);
  if (error) throw new Error(`push unsubscribe failed: ${error.message}`);
  return ok({ subscribed: false });
});
