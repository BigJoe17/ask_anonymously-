"use client";

import { CornerDownRightIcon, GlobeIcon, LockIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { timeAgo } from "@/lib/format";
import type { InboxMessage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SenderLabel } from "./sender-label";

export function MessageCard({
  message,
  onOpen,
  isNew,
}: {
  message: InboxMessage;
  onOpen: (message: InboxMessage) => void;
  isNew?: boolean;
}) {
  return (
    <article
      className={cn(
        "nb-press group relative rounded-2xl border-2 bg-card p-4 shadow-nb sm:p-5",
        !message.isRead && "bg-secondary text-[#111]",
        isNew && "animate-pop",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(message)}
        className="absolute inset-0 z-0 rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Open message${message.isRead ? "" : " (unread)"}`}
      />
      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3">
        <div className="pointer-events-auto">
          <SenderLabel message={message} size="sm" />
        </div>
        <div className="flex items-center gap-2">
          {!message.isRead ? (
            <Badge className="rounded-full border-[#111] bg-blush px-2 text-[10px] tracking-wide text-[#111] uppercase">New</Badge>
          ) : null}
          <time dateTime={message.createdAt} suppressHydrationWarning className={cn("text-xs font-bold whitespace-nowrap", message.isRead ? "text-muted-foreground" : "text-[#111]/70")}>
            {timeAgo(message.createdAt)}
          </time>
        </div>
      </div>
      <p
        className={cn(
          "pointer-events-none relative z-10 mt-3 line-clamp-4 text-base leading-relaxed font-medium break-words whitespace-pre-line",
          !message.isRead && "font-bold",
        )}
      >
        {message.content}
      </p>
      {message.reply ? (
        <div className="pointer-events-none relative z-10 mt-3 flex gap-2 rounded-xl border-t-2 border-dashed border-current/40 px-1 pt-3 text-sm font-medium">
          <CornerDownRightIcon className="mt-0.5 size-4 shrink-0 text-foreground" />
          <p className="line-clamp-2 flex-1">{message.reply.content}</p>
          {message.reply.isPublic ? (
            <GlobeIcon className="mt-0.5 size-3.5 shrink-0" aria-label="Public answer" />
          ) : (
            <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-label="Private reply" />
          )}
        </div>
      ) : null}
    </article>
  );
}

export function MessageCardSkeleton() {
  return (
    <div className="rounded-2xl border-2 bg-card p-5" aria-hidden>
      <div className="flex items-center gap-2.5">
        <div className="size-8 animate-pulse rounded-full bg-muted" />
        <div className="space-y-1.5">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="h-2.5 w-16 animate-pulse rounded bg-muted" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
