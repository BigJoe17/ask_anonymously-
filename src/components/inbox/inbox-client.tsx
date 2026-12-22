"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { InboxIcon, Loader2Icon, RefreshCwIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { useLive, useNewMessages } from "@/components/app/live-provider";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch } from "@/lib/api/client";
import type { InboxMessage } from "@/lib/types";
import { MessageCard, MessageCardSkeleton } from "./message-card";
import { MessageDialog } from "./message-dialog";

type Filter = "all" | "unread" | "answered" | "archived";
type Page = { messages: InboxMessage[]; nextCursor: string | null };

function matches(filter: Filter, m: InboxMessage) {
  if (filter === "archived") return m.archivedAt !== null;
  if (m.archivedAt !== null) return false;
  if (filter === "unread") return !m.isRead;
  if (filter === "answered") return Boolean(m.reply);
  return true;
}

export function InboxClient({
  initial,
  username,
  showAnswers,
}: {
  initial: Page;
  username: string;
  showAnswers: boolean;
}) {
  const { refreshUnread } = useLive();
  const [filter, setFilter] = useState<Filter>("all");
  const [messages, setMessages] = useState(initial.messages);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState<"filter" | "more" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());

  const load = useCallback(async (nextFilter: Filter, nextCursor?: string) => {
    const params = new URLSearchParams({ filter: nextFilter, limit: "20" });
    if (nextCursor) params.set("cursor", nextCursor);
    return apiFetch<Page>(`/api/messages?${params}`);
  }, []);

  const changeFilter = async (value: string) => {
    const next = value as Filter;
    setFilter(next);
    setLoading("filter");
    setError(null);
    const res = await load(next);
    setLoading(null);
    if (!res.ok) return setError(res.error.message);
    setMessages(res.data.messages);
    setCursor(res.data.nextCursor);
  };

  const loadMore = async () => {
    if (!cursor) return;
    setLoading("more");
    const res = await load(filter, cursor);
    setLoading(null);
    if (!res.ok) return toast.error(res.error.message);
    setMessages((prev) => [...prev, ...res.data.messages.filter((m) => !prev.some((p) => p.id === m.id))]);
    setCursor(res.data.nextCursor);
  };

  // Realtime: fetch the full message (with sender profile) and prepend it.
  useNewMessages(async ({ id }) => {
    const res = await apiFetch<InboxMessage>(`/api/messages/${id}`);
    if (!res.ok) return;
    if (matches(filter, res.data)) {
      setMessages((prev) => (prev.some((m) => m.id === id) ? prev : [res.data, ...prev]));
      setFreshIds((prev) => new Set(prev).add(id));
    }
    toast("New message 💌", { description: res.data.senderMode === "anonymous" ? "Someone sent you an anonymous message." : `From @${res.data.sender?.username ?? "someone"}` });
  });

  const updateMessage = (updated: InboxMessage) => {
    setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    void refreshUnread();
  };

  const removeMessage = (id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    void refreshUnread();
  };

  const open = async (message: InboxMessage) => {
    setOpenId(message.id);
    if (!message.isRead) {
      updateMessage({ ...message, isRead: true });
      const res = await apiFetch(`/api/messages/${message.id}`, { method: "PATCH", json: { isRead: true } });
      if (!res.ok) updateMessage(message);
      void refreshUnread();
    }
  };

  const openMessage = messages.find((m) => m.id === openId) ?? null;
  const visible = messages.filter((m) => matches(filter, m));

  return (
    <div className="space-y-5">
      <Tabs value={filter} onValueChange={changeFilter}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="all" className="flex-1 sm:flex-none">All</TabsTrigger>
          <TabsTrigger value="unread" className="flex-1 sm:flex-none">Unread</TabsTrigger>
          <TabsTrigger value="answered" className="flex-1 sm:flex-none">Answered</TabsTrigger>
          <TabsTrigger value="archived" className="flex-1 sm:flex-none">Archived</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading === "filter" ? (
        <div className="grid gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <MessageCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border-2 border-dashed p-10 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={() => changeFilter(filter)}>
            <RefreshCwIcon /> Try again
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <EmptyInbox filter={filter} username={username} />
      ) : (
        <div className="grid gap-4">
          {visible.map((m) => (
            <MessageCard key={m.id} message={m} onOpen={open} isNew={freshIds.has(m.id)} />
          ))}
          {cursor ? (
            <Button variant="outline" onClick={loadMore} disabled={loading === "more"} className="mx-auto mt-2 px-6">
              {loading === "more" ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Load older messages
            </Button>
          ) : null}
        </div>
      )}

      <MessageDialog
        key={openMessage?.id ?? "closed"}
        message={openMessage}
        onOpenChange={(o) => !o && setOpenId(null)}
        onUpdate={updateMessage}
        onDelete={removeMessage}
        username={username}
        showAnswers={showAnswers}
      />
    </div>
  );
}

function EmptyInbox({ filter, username }: { filter: Filter; username: string }) {
  const copy = {
    all: { title: "Your inbox is waiting", body: "Share your link and messages will appear here instantly." },
    unread: { title: "All caught up", body: "You've read every message. Nice." },
    answered: { title: "No answers yet", body: "Open a message and reply. Only you see your replies unless you share one." },
    archived: { title: "Nothing archived", body: "Archive messages you're done with to keep your inbox tidy. They'll wait here." },
  }[filter];

  return (
    <div className="rounded-2xl border-2 border-dashed bg-card px-6 py-14 text-center">
      <span className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl border-2 border-[#111] bg-secondary text-[#111] shadow-nb">
        <InboxIcon className="size-7" />
      </span>
      <h2 className="text-lg">{copy.title}</h2>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">{copy.body}</p>
      {filter === "all" ? (
        <Button asChild className="mt-5">
          <Link href={`/dashboard`}>
            <Share2Icon /> Share @{username}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
