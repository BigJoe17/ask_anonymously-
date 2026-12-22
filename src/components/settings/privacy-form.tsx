"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api/client";

type Prefs = { acceptingMessages: boolean; allowAnonymous: boolean; allowIdentified: boolean; showAnswers: boolean };

const ROWS: Array<{ key: keyof Prefs; title: string; body: string }> = [
  { key: "acceptingMessages", title: "Accept new messages", body: "Turn off to pause your inbox. Your profile stays visible." },
  { key: "allowAnonymous", title: "Allow anonymous messages", body: "Anyone with your link can message you without signing in." },
  { key: "allowIdentified", title: "Allow messages with a name", body: "Signed-in people can choose to show who they are." },
  { key: "showAnswers", title: "Allow shareable answer links", body: "Answers you allow can be opened from a link you share. Your profile never lists them, and senders are never shown." },
];

export function PrivacyForm({ initial }: { initial: Prefs }) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, setPending] = useState<keyof Prefs | null>(null);

  const toggle = async (key: keyof Prefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    if (!next.allowAnonymous && !next.allowIdentified) {
      toast.error("Keep at least one message type on, or pause your inbox instead.");
      return;
    }
    setPrefs(next);
    setPending(key);
    const res = await apiFetch("/api/profile", { method: "PATCH", json: { [key]: value } });
    setPending(null);
    if (!res.ok) {
      setPrefs(prefs);
      toast.error(res.error.message);
    } else toast.success("Saved");
  };

  return (
    <ul className="divide-y">
      {ROWS.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
          <label htmlFor={`pref-${row.key}`} className="min-w-0">
            <span className="block text-sm font-medium">{row.title}</span>
            <span className="block text-xs text-muted-foreground">{row.body}</span>
          </label>
          <Switch id={`pref-${row.key}`} checked={prefs[row.key]} disabled={pending === row.key} onCheckedChange={(v) => toggle(row.key, v)} />
        </li>
      ))}
    </ul>
  );
}
