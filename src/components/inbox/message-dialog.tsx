"use client";

import { useState } from "react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BanIcon,
  EyeOffIcon,
  FlagIcon,
  Loader2Icon,
  MailIcon,
  MoreHorizontalIcon,
  SendIcon,
  Share2Icon,
  SparklesIcon,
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
import { REACTION_META } from "@/lib/reactions";
import type { InboxMessage, InboxReply } from "@/lib/types";
import { LIMITS, REACTIONS, type Reaction } from "@/lib/validation/schemas";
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
  const [isPublic, setIsPublic] = useState(message?.reply?.isPublic ?? false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "block" | "unreply" | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);

  if (!message) return null;
  const hidden = message.flagged && !revealed;

  const react = async (reaction: Reaction) => {
    const next = message.reaction === reaction ? null : reaction;
    onUpdate({ ...message, reaction: next });
    const res = await apiFetch(`/api/messages/${message.id}`, { method: "PATCH", json: { reaction: next } });
    if (!res.ok) {
      onUpdate(message);
      toast.error(res.error.message);
    }
  };

  const setArchived = async (archived: boolean) => {
    const optimistic = {
      ...message,
      archivedAt: archived ? new Date().toISOString() : null,
      isRead: archived ? true : message.isRead,
    };
    onUpdate(optimistic);
    onOpenChange(false);
    const res = await apiFetch<{ archivedAt: string | null; isRead: boolean }>(`/api/messages/${message.id}`, {
      method: "PATCH",
      json: { archived },
    });
    if (!res.ok) {
      onUpdate(message);
      toast.error(res.error.message);
      return;
    }
    onUpdate({ ...optimistic, archivedAt: res.data.archivedAt, isRead: res.data.isRead });
    toast.success(archived ? "Archived" : "Moved back to your inbox", {
      action: archived ? { label: "Undo", onClick: () => void undoArchive() } : undefined,
    });
  };

  const undoArchive = async () => {
    const res = await apiFetch(`/api/messages/${message.id}`, { method: "PATCH", json: { archived: false } });
    if (res.ok) onUpdate({ ...message, archivedAt: null });
    else toast.error(res.error.message);
  };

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
    toast.success("Reply saved");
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
          <div className="bg-askly relative rounded-t-[inherit] border-b-2 border-[#111] px-6 pt-10 pb-8">
            <DialogTitle className="sr-only">Message</DialogTitle>
            <DialogDescription className="sr-only">
              {message.senderMode === "anonymous" ? "Anonymous message" : "Message from an identified sender"}
            </DialogDescription>
            {message.prompt ? (
              <p className="mx-auto mb-4 flex w-fit max-w-full items-start gap-1.5 rounded-full border-2 border-[#111] bg-card px-3 py-1 text-xs font-bold text-foreground">
                <SparklesIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                <span className="line-clamp-2">{message.prompt}</span>
              </p>
            ) : null}
            {hidden ? (
              <div className="mx-auto max-w-sm rounded-2xl border-2 border-[#111] bg-card p-4 text-center text-foreground shadow-nb-sm">
                <EyeOffIcon className="mx-auto size-6 text-destructive" aria-hidden />
                <p className="mt-2 text-sm font-bold">This message may contain abusive language.</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  It was hidden automatically. You can report or block the sender without reading it.
                </p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setRevealed(true)}>
                  Show message
                </Button>
              </div>
            ) : (
              <p className="text-center font-display text-xl leading-snug break-words whitespace-pre-line sm:text-2xl">
                {message.content}
              </p>
            )}
          </div>

          <div className="space-y-5 bg-background px-5 pt-5 pb-6 sm:px-6">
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
                    <DropdownMenuItem onSelect={() => setArchived(!message.archivedAt)}>
                      {message.archivedAt ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                      {message.archivedAt ? "Move to inbox" : "Archive"}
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

            {/* Reactions: private to the recipient */}
            <div role="group" aria-label="React to this message" className="flex flex-wrap items-center gap-1.5">
              {REACTIONS.map((key) => {
                const active = message.reaction === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    aria-label={REACTION_META[key].label}
                    title={REACTION_META[key].label}
                    onClick={() => react(key)}
                    className={cn(
                      "grid size-10 place-items-center rounded-full border-2 text-lg transition-[transform,background-color] duration-150 active:scale-90",
                      active ? "border-[#111] bg-sun shadow-nb-sm" : "border-transparent hover:border-border hover:bg-muted",
                    )}
                  >
                    {REACTION_META[key].emoji}
                  </button>
                );
              })}
              <span className="ml-auto text-xs text-muted-foreground">Only you see reactions</span>
            </div>

            {/* Reply composer */}
            <div className="space-y-3">
              <Label htmlFor="reply" className="text-sm font-bold">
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
              <label className="flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5">
                <span className="text-sm">
                  <span className="font-medium">Allow a shareable link</span>
                  <span className="block text-xs text-muted-foreground">
                    Only people you send the link to can see this answer. It&apos;s never listed on your profile.
                  </span>
                </span>
                <Switch checked={isPublic} onCheckedChange={setIsPublic} aria-label="Allow a shareable link" />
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
                  className="shadow-glow"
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
        description="Any shared link to this answer will stop working."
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
