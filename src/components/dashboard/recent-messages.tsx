"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import { useNewMessages } from "@/components/app/live-provider";
import { MessageCard } from "@/components/inbox/message-card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import type { InboxMessage } from "@/lib/types";
import { useRouter } from "next/navigation";

export function RecentMessages({ initial }: { initial: InboxMessage[] }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useNewMessages(async ({ id }) => {
    const res = await apiFetch<InboxMessage>(`/api/messages/${id}`);
    if (!res.ok) return;
    setMessages((prev) => [res.data, ...prev.filter((m) => m.id !== id)].slice(0, 5));
    setFresh((prev) => new Set(prev).add(id));
  });

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recent messages</h2>
        <Button asChild variant="ghost" size="sm" className="rounded-full">
          <Link href="/inbox">
            Open inbox <ArrowRightIcon />
          </Link>
        </Button>
      </div>
      {messages.length === 0 ? (
        <div className="rounded-3xl border border-dashed bg-card/60 px-6 py-10 text-center">
          <SparklesIcon className="mx-auto size-7 text-primary" />
          <p className="mt-3 font-medium">No messages yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Share your link above. New messages pop in here live.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {messages.map((m) => (
            <MessageCard key={m.id} message={m} isNew={fresh.has(m.id)} onOpen={() => router.push("/inbox")} />
          ))}
        </div>
      )}
    </section>
  );
}
