"use client";

import { useState } from "react";
import { InboxIcon, MailOpenIcon, MessageSquareReplyIcon } from "lucide-react";
import { useLive, useNewMessages } from "@/components/app/live-provider";

export function LiveStats({ total, unread, answered }: { total: number; unread: number; answered: number }) {
  const live = useLive();
  const [liveTotal, setLiveTotal] = useState(total);
  useNewMessages(() => setLiveTotal((n) => n + 1));

  const stats = [
    { label: "Messages", value: liveTotal, icon: InboxIcon, color: "bg-secondary" },
    { label: "Unread", value: live.unread ?? unread, icon: MailOpenIcon, color: "bg-blush" },
    { label: "Answered", value: answered, icon: MessageSquareReplyIcon, color: "bg-mint" },
  ];

  return (
    <div className="grid grid-cols-3 gap-3">
      {stats.map((s) => (
        <div key={s.label} className={`rounded-2xl border-2 border-[#111] p-4 text-[#111] shadow-nb sm:p-5 ${s.color}`}>
          <s.icon className="size-5" />
          <p className="mt-3 font-display text-2xl tabular-nums sm:text-3xl" aria-live="polite">
            {s.value}
          </p>
          <p className="text-xs font-bold sm:text-sm">{s.label}</p>
        </div>
      ))}
    </div>
  );
}
