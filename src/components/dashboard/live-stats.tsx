"use client";

import { useState } from "react";
import { InboxIcon, MailOpenIcon, MessageSquareReplyIcon } from "lucide-react";
import { useLive, useNewMessages } from "@/components/app/live-provider";

export function LiveStats({ total, unread, answered }: { total: number; unread: number; answered: number }) {
  const live = useLive();
  const [liveTotal, setLiveTotal] = useState(total);
  useNewMessages(() => setLiveTotal((n) => n + 1));

  const stats = [
    { label: "Messages", value: liveTotal, icon: InboxIcon },
    { label: "Unread", value: live.unread ?? unread, icon: MailOpenIcon, highlight: true },
    { label: "Answered", value: answered, icon: MessageSquareReplyIcon },
  ];

  return (
    <div className="grid grid-cols-3 gap-3">
      {stats.map((s) => (
        <div key={s.label} className="rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
          <s.icon className={s.highlight && s.value ? "size-5 text-primary" : "size-5 text-muted-foreground"} />
          <p className="mt-3 font-display text-2xl font-bold tabular-nums sm:text-3xl" aria-live="polite">
            {s.value}
          </p>
          <p className="text-xs text-muted-foreground sm:text-sm">{s.label}</p>
        </div>
      ))}
    </div>
  );
}
