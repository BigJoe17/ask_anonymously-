import type { NextRequest } from "next/server";
import { fail, handle, ok, readJson, validationFailed } from "@/lib/api/response";
import { getApiContext } from "@/lib/auth/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewReportSchema, uuidSchema } from "@/lib/validation/schemas";

/** Moderators: update a report's status and optionally remove the message. */
export const PATCH = handle(async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { supabase, user } = await getApiContext();
  if (!user) return fail("unauthorized", "Sign in first.");

  const { data: isModerator, error: modError } = await supabase.rpc("is_moderator");
  if (modError) throw new Error(modError.message);
  if (!isModerator) return fail("forbidden", "Only moderators can review reports.");

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return fail("not_found", "Report not found.");

  const json = await readJson(request);
  if (!json.ok) return fail("bad_request", "Request body must be valid JSON.");
  const parsed = reviewReportSchema.safeParse(json.body);
  if (!parsed.success) return validationFailed(parsed.error);

  // RLS restricts updates to moderators.
  const { data: report, error } = await supabase
    .from("reports")
    .update({
      status: parsed.data.status,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id.data)
    .select("id, status, message_id, reporter_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!report) return fail("not_found", "Report not found.");

  const admin = createAdminClient();
  let messageDeleted = false;
  if (parsed.data.status === "actioned" && parsed.data.deleteMessage && report.message_id) {
    const { error: deleteError } = await admin.from("messages").delete().eq("id", report.message_id);
    if (deleteError) throw new Error(deleteError.message);
    messageDeleted = true;
  }

  if (report.reporter_id && parsed.data.status !== "reviewing") {
    await admin.from("notifications").insert({ user_id: report.reporter_id, type: "report_reviewed" });
  }

  return ok({ id: report.id, status: report.status, messageDeleted });
});
