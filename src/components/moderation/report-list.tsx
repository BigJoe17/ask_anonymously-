"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { REPORT_REASON_LABELS } from "@/lib/validation/schemas";

export type ModReport = {
  id: string;
  reason: keyof typeof REPORT_REASON_LABELS;
  details: string;
  content: string;
  senderMode: "anonymous" | "identified" | null;
  status: "pending" | "reviewing" | "actioned" | "dismissed";
  messageExists: boolean;
  createdAt: string;
};

export function ReportList({ initial }: { initial: ModReport[] }) {
  const [reports, setReports] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);

  const review = async (id: string, status: "reviewing" | "actioned" | "dismissed", deleteMessage = false) => {
    setBusy(id + status);
    const res = await apiFetch<{ status: ModReport["status"]; messageDeleted: boolean }>(`/api/reports/${id}`, {
      method: "PATCH",
      json: { status, deleteMessage },
    });
    setBusy(null);
    if (!res.ok) return toast.error(res.error.message);
    setReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: res.data.status, messageExists: r.messageExists && !res.data.messageDeleted } : r)),
    );
    toast.success(`Report marked ${status}`);
  };

  if (reports.length === 0) {
    return <div className="rounded-2xl border-2 border-dashed p-10 text-center text-sm text-muted-foreground">No open reports. 🎉</div>;
  }

  return (
    <ul className="grid gap-3">
      {reports.map((r) => (
        <li key={r.id} className="rounded-2xl border-2 bg-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="destructive">{REPORT_REASON_LABELS[r.reason]}</Badge>
            <Badge variant="secondary">{r.status}</Badge>
            <Badge variant="outline">{r.senderMode ?? "unknown"} sender</Badge>
            {!r.messageExists ? <Badge variant="outline">message deleted</Badge> : null}
            <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</span>
          </div>
          <blockquote className="mt-3 rounded-2xl bg-muted px-4 py-3 text-sm break-words whitespace-pre-line">{r.content}</blockquote>
          {r.details ? <p className="mt-2 text-sm text-muted-foreground">Reporter note: {r.details}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {(["reviewing", "dismissed"] as const).map((s) => (
              <Button key={s} size="sm" variant="outline" disabled={busy !== null || r.status === s} onClick={() => review(r.id, s)}>
                {busy === r.id + s ? <Loader2Icon className="size-3.5 animate-spin" /> : null}
                {s === "reviewing" ? "Mark reviewing" : "Dismiss"}
              </Button>
            ))}
            <Button size="sm" variant="destructive" disabled={busy !== null} onClick={() => review(r.id, "actioned", r.messageExists)}>
              {busy === r.id + "actioned" ? <Loader2Icon className="size-3.5 animate-spin" /> : null}
              {r.messageExists ? "Action & remove message" : "Mark actioned"}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
