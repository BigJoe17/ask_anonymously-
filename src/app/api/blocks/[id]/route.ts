import type { NextRequest } from "next/server";
import { fail, handle, ok } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { uuidSchema } from "@/lib/validation/schemas";

/** Unblock. */
export const DELETE = handle(async (_request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in to manage blocks.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", "Block not found.");

  const { data, error } = await supabase
    .from("blocks")
    .delete()
    .eq("id", id.data)
    .eq("blocker_id", user.id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) return fail("not_found", "Block not found.");
  return ok({ deleted: true });
});
