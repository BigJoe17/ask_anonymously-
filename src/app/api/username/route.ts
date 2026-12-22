import type { NextRequest } from "next/server";
import { fail, handle, ok } from "@/lib/api/response";
import { createPublicClient } from "@/lib/supabase/public";
import { usernameSchema } from "@/lib/validation/schemas";

/** Username availability for the sign-up and settings forms. */
export const GET = handle(async (request: NextRequest) => {
  const parsed = usernameSchema.safeParse(request.nextUrl.searchParams.get("u") ?? "");
  if (!parsed.success) {
    return ok({ available: false, reason: parsed.error.issues[0]?.message ?? "Invalid username." });
  }

  const { data, error } = await createPublicClient()
    .from("profiles")
    .select("id")
    .eq("username", parsed.data)
    .maybeSingle();
  if (error) return fail("server_error", "Couldn't check that username.");

  return ok({ available: !data, reason: data ? "That username is taken." : null });
});
