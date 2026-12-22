"use client";

import { useState } from "react";
import {
  BanIcon,
  FlagIcon,
  Loader2Icon,
  MailIcon,
  MoreHorizontalIcon,
  SendIcon,
  Share2Icon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import type { InboxMessage, InboxReply } from "@/lib/types";
import { LIMITS } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { ConfirmDialog, ReportDialog } from "./message-actions";
import { SenderLabel } from "./sender-label";
import { ShareDialog } from "./share-dialog";

type Props = {
  message: InboxMessage | null;
  onOpenChange: (open: boolean) => void;
  onUpdate: (message: InboxMessage) => void;
  onDelete: (id: string) => void;
  username: string;
  showAnswers: boolean;
};

export function MessageDialog({ message, onOpenChange, onUpdate, onDelete, username, showAnswers }: Props) {
  // Keyed by message id in the parent, so state initialises per message.
  const [reply, setReply] = useState(message?.reply?.content ?? "");
  const [isPublic, setIsPublic] = useState(message?.reply?.isPublic ?? true);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "block" | "unreply" | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  if (!message) return null;

  const setRead = async (isRead: boolean) => {
    onUpdate({ ...message, isRead });
    const res = await apiFetch(`/api/messages/${message.id}`, { method: "PATCH", json: { isRead } });
    if (!res.ok) {
      onUpdate({ ...message, isRead: !isRead });
      toast.error(res.error.message);
    }
  };

  const saveReply = async () => {
    setSaving(true);
    const res = await apiFetch<InboxReply>(`/api/messages/${message.id}/reply`, {
      method: "POST",
      json: { content: reply, isPublic },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    onUpdate({ ...message, isRead: true, reply: res.data });
    toast.success(isPublic ? "Answer posted to your profile" : "Reply saved");
  };

  const removeReply = async () => {
    const res = await apiFetch(`/api/messages/${message.id}/reply`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(res.error.message);
      return false;
    }
    onUpdate({ ...message, reply: null });
    setReply("");
    toast.success("Reply removed");
    return true;
  };

  const deleteMessage = async () => {
    const res = await apiFetch(`/api/messages/${message.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(res.error.message);
      return false;
    }
    onDelete(message.id);
    onOpenChange(false);
    toast.success("Message deleted");
    return true;
  };

  const blockSender = async () => {
    const res = await apiFetch<{ alreadyBlocked: boolean }>("/api/blocks", {
      method: "POST",
      json: { messageId: message.id },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return false;
    }
    toast.success(res.data.alreadyBlocked ? "This sender is already blocked" : "Sender blocked", {
      description: "You won't receive new messages from them. Manage blocks in Settings.",
    });
    return true;
  };

  const remaining = LIMITS.replyMax - reply.length;
  const unchanged = message.reply && message.reply.content === reply.trim() && message.reply.isPublic === isPublic;

  return (
    <>
      <Dialog open={Boolean(message)} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
          {/* Question card */}
          <div className="bg-askly relative rounded-t-[inherit] px-6 pt-8 pb-10 text-white">
            <DialogTitle className="sr-only">Message</DialogTitle>
            <DialogDescription className="sr-only">
              {message.senderMode === "anonymous" ? "Anonymous message" : "Message from an identified sender"}
            </DialogDescription>
            <p className="text-center text-xl leading-snug font-semibold break-words whitespace-pre-line sm:text-2xl">
              {message.content}
            </p>
          </div>

          <div className="-mt-5 space-y-5 rounded-t-3xl bg-background px-5 pt-5 pb-6 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <SenderLabel message={message} />
              <div className="flex items-center gap-1">
                <time dateTime={message.createdAt} className="hidden text-xs text-muted-foreground sm:block">
                  {formatDateTime(message.createdAt)}
                </time>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  aria-label="Share to your story"
                  onClick={() => setShareOpen(true)}
                >
                  <Share2Icon />
                </Button>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-full" aria-label="Message actions">
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onSelect={() => setRead(!message.isRead)}>
                      <MailIcon /> Mark as {message.isRead ? "unread" : "read"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setConfirm("block")}>
                      <BanIcon /> Block sender
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setReportOpen(true)}>
                      <FlagIcon /> Report
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
                      <Trash2Icon /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Reply composer */}
            <div className="space-y-3">
              <Label htmlFor="reply" className="text-sm font-semibold">
                {message.reply ? "Your reply" : "Reply"}
              </Label>
              <div className="relative">
                <Textarea
                  id="reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  maxLength={LIMITS.replyMax}
                  rows={3}
                  placeholder="Write your answer…"
                  className="min-h-24 resize-none rounded-2xl pb-7"
                />
                <span
                  className={cn(
                    "absolute right-3 bottom-2 text-[11px] text-muted-foreground tabular-nums",
                    remaining < 40 && "text-destructive",
                  )}
                >
                  {remaining}
                </span>
              </div>
              <label className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5">
                <span className="text-sm">
                  <span className="font-medium">Show on my public profile</span>
                  <span className="block text-xs text-muted-foreground">
                    Shares the question and your answer, never who sent it.
                  </span>
                </span>
                <Switch checked={isPublic} onCheckedChange={setIsPublic} aria-label="Show on my public profile" />
              </label>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                {message.reply ? (
                  <Button variant="ghost" onClick={() => setConfirm("unreply")} disabled={saving}>
                    Remove reply
                  </Button>
                ) : null}
                <Button
                  onClick={saveReply}
                  disabled={saving || !reply.trim() || Boolean(unchanged)}
                  className="rounded-xl shadow-glow"
                >
                  {saving ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
                  {message.reply ? "Update reply" : "Send reply"}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this message?"
        description="It will be removed from your inbox permanently, along with any reply. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={deleteMessage}
      />
      <ConfirmDialog
        open={confirm === "block"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Block this sender?"
        description={
          message.senderMode === "anonymous"
            ? "Future messages from this anonymous sender won't reach you. They won't be told. Blocking anonymous senders is best-effort: someone on a different network may still get through."
            : "You won't receive any more messages from this account. They won't be told."
        }
        confirmLabel="Block"
        destructive
        onConfirm={blockSender}
      />
      <ConfirmDialog
        open={confirm === "unreply"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Remove your reply?"
        description="It will also disappear from your public profile."
        confirmLabel="Remove"
        destructive
        onConfirm={removeReply}
      />
      <ReportDialog messageId={message.id} open={reportOpen} onOpenChange={setReportOpen} />
      <ShareDialog
        message={message}
        username={username}
        showAnswers={showAnswers}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </>
  );
}
