import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { ReportList, type ModReport } from "@/components/moderation/report-list";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Moderation" };

export default function ModerationPage() {
  return (
    <>
      <PageHeader title="Moderation" description="Open reports, oldest first. Reporter identities are not shown." />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-3xl" />}>
        <Reports />
      </Suspense>
    </>
  );
}

async function Reports() {
  const viewer = await requireViewer("/moderation");
  if (!viewer.isModerator) notFound();

  const supabase = await createClient();
  // RLS: moderators can read all reports.
  const { data, error } = await supabase
    .from("reports")
    .select("id, reason, details, message_content, message_sender_mode, status, message_id, created_at")
    .in("status", ["pending", "reviewing"])
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);

  const reports: ModReport[] = (data ?? []).map((r) => ({
    id: r.id,
    reason: r.reason,
    details: r.details,
    content: r.message_content,
    senderMode: r.message_sender_mode,
    status: r.status,
    messageExists: Boolean(r.message_id),
    createdAt: r.created_at,
  }));
  return <ReportList initial={reports} />;
}
