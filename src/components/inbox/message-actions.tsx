"use client";

import { useState } from "react";
import { FlagIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { LIMITS, REPORT_REASON_LABELS, reportReasonSchema } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";

type ReportReason = keyof typeof REPORT_REASON_LABELS;

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<boolean>;
}) {
  const [pending, setPending] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            variant={destructive ? "destructive" : "default"}
            onClick={async (e) => {
              e.preventDefault();
              setPending(true);
              const done = await onConfirm();
              setPending(false);
              if (done) onOpenChange(false);
            }}
          >
            {pending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ReportDialog({
  messageId,
  open,
  onOpenChange,
  onReported,
}: {
  messageId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReported?: (result: { blocked: boolean }) => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [blockSender, setBlockSender] = useState(true);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!reason) return;
    setPending(true);
    const res = await apiFetch<{ reported: boolean; alreadyReported: boolean; blocked: boolean }>("/api/reports", {
      method: "POST",
      json: { messageId, reason, details, blockSender },
    });
    setPending(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      res.data.alreadyReported
        ? "You've already reported this message. Our team will review it."
        : "Thanks for reporting. Our team will review it.",
      { description: res.data.blocked ? "The sender has been blocked." : undefined },
    );
    onReported?.({ blocked: res.data.blocked });
    onOpenChange(false);
    setReason(null);
    setDetails("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FlagIcon className="size-4 text-destructive" /> Report message
          </DialogTitle>
          <DialogDescription>
            Reports are reviewed by the ASKLY team. If you&apos;re in danger, contact local emergency services.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <legend className="sr-only">Reason</legend>
          {reportReasonSchema.options.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={reason === value}
              onClick={() => setReason(value)}
              className={cn(
                "rounded-xl border-2 px-3 py-2.5 text-left text-sm transition-colors",
                reason === value ? "border-border bg-secondary font-bold text-[#111] shadow-nb-sm" : "border-border font-medium hover:bg-muted",
              )}
            >
              {REPORT_REASON_LABELS[value]}
            </button>
          ))}
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="report-details">Anything else? (optional)</Label>
          <Textarea
            id="report-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={LIMITS.reportDetailsMax}
            rows={3}
            className="rounded-xl"
          />
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border-2 px-3 py-2.5">
          <span className="text-sm">
            <span className="font-medium">Also block this sender</span>
            <span className="block text-xs text-muted-foreground">They won&apos;t be told.</span>
          </span>
          <Switch checked={blockSender} onCheckedChange={setBlockSender} />
        </label>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={!reason || pending}>
            {pending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Submit report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
