"use client";

import { useRef, useState } from "react";
import { CheckIcon, Link2Icon, Loader2Icon, PauseCircleIcon, UserRoundIcon, UsersIcon, VenetianMaskIcon } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type Prefs = { acceptingMessages: boolean; allowAnonymous: boolean; allowIdentified: boolean; showAnswers: boolean };
type Who = "both" | "anonymous" | "identified";

const WHO_OPTIONS: Array<{ value: Who; title: string; body: string; icon: typeof UsersIcon }> = [
  { value: "both", title: "Everyone", body: "Senders choose to hide or show their name.", icon: UsersIcon },
  { value: "anonymous", title: "Anonymous only", body: "Nobody's name is ever shown to you.", icon: VenetianMaskIcon },
  { value: "identified", title: "Names only", body: "Senders must sign in and show their name.", icon: UserRoundIcon },
];

const whoOf = (p: Prefs): Who => (p.allowAnonymous && p.allowIdentified ? "both" : p.allowAnonymous ? "anonymous" : "identified");
const prefsFor = (who: Who) => ({ allowAnonymous: who !== "identified", allowIdentified: who !== "anonymous" });

/**
 * Privacy settings. Changes apply on screen immediately and save in the
 * background; if a save fails, that setting snaps back and an error explains why.
 */
export function PrivacyForm({ initial }: { initial: Prefs }) {
  const [prefs, setPrefs] = useState(initial);
  const [saving, setSaving] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  /** What the server last confirmed, to roll back to on failure. */
  const confirmed = useRef(initial);

  const save = async (patch: Partial<Prefs>) => {
    setPrefs((p) => ({ ...p, ...patch }));
    setSaving((n) => n + 1);
    const res = await apiFetch<Prefs>("/api/profile", { method: "PATCH", json: patch });
    setSaving((n) => n - 1);
    if (res.ok) {
      confirmed.current = { ...confirmed.current, ...patch };
      setSavedAt(Date.now());
    } else {
      const keys = Object.keys(patch) as Array<keyof Prefs>;
      setPrefs((p) => ({ ...p, ...Object.fromEntries(keys.map((k) => [k, confirmed.current[k]])) }));
      toast.error(res.error.message);
    }
  };

  const who = whoOf(prefs);
  const paused = !prefs.acceptingMessages;

  return (
    <div className="space-y-6">
      {/* Inbox on/off */}
      <SettingRow
        id="pref-accepting"
        icon={paused ? PauseCircleIcon : CheckIcon}
        title="Receive new messages"
        body={paused ? "Paused. Your link still works, but nobody can send you anything." : "On. Anyone with your link can message you."}
        checked={prefs.acceptingMessages}
        onChange={(v) => save({ acceptingMessages: v })}
      />

      {/* Who can message */}
      <fieldset className={cn("space-y-3 transition-opacity", paused && "opacity-60")}>
        <legend className="mb-3 text-sm font-bold">Who can message you</legend>
        <div role="radiogroup" aria-label="Who can message you" className="grid gap-3 sm:grid-cols-3">
          {WHO_OPTIONS.map((opt) => {
            const selected = who === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => !selected && save(prefsFor(opt.value))}
                className={cn(
                  "relative flex flex-col items-start gap-1.5 rounded-xl border-2 border-border p-3.5 text-left transition-[transform,box-shadow,background-color] duration-100 outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  selected
                    ? "bg-secondary text-[#111] shadow-nb-sm"
                    : "bg-card hover:translate-x-px hover:translate-y-px hover:bg-muted",
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <opt.icon className="size-5" />
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-5 place-items-center rounded-full border-2 border-current",
                      selected && "border-[#111] bg-[#111] text-secondary",
                    )}
                  >
                    {selected ? <CheckIcon className="size-3" strokeWidth={4} /> : null}
                  </span>
                </span>
                <span className="text-sm font-bold">{opt.title}</span>
                <span className={cn("text-xs font-medium", selected ? "text-[#111]/75" : "text-muted-foreground")}>
                  {opt.body}
                </span>
              </button>
            );
          })}
        </div>
        {paused ? <p className="text-xs font-medium text-muted-foreground">Applies when you receive messages again.</p> : null}
      </fieldset>

      {/* Sharing */}
      <SettingRow
        id="pref-share"
        icon={Link2Icon}
        title="Shareable answer links"
        body="Lets you share a link to an answer you choose. Your profile never lists answers, and senders are never shown."
        checked={prefs.showAnswers}
        onChange={(v) => save({ showAnswers: v })}
      />

      <p className="flex h-5 items-center gap-1.5 text-xs font-bold text-muted-foreground" role="status" aria-live="polite">
        {saving > 0 ? (
          <>
            <Loader2Icon className="size-3.5 animate-spin" /> Saving…
          </>
        ) : savedAt ? (
          <>
            <CheckIcon className="size-3.5" strokeWidth={3} /> All changes saved
          </>
        ) : null}
      </p>
    </div>
  );
}

function SettingRow({
  id,
  icon: Icon,
  title,
  body,
  checked,
  onChange,
}: {
  id: string;
  icon: typeof UsersIcon;
  title: string;
  body: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-xl border-2 border-border px-4 py-3.5 transition-colors",
        checked ? "bg-mint/25" : "bg-card",
      )}
    >
      <label htmlFor={id} className="flex min-w-0 cursor-pointer items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border-2 border-[#111] text-[#111] transition-colors",
            checked ? "bg-mint" : "bg-[#e3d5b8]",
          )}
        >
          <Icon className="size-4" />
        </span>
        <span>
          <span className="block text-sm font-bold">{title}</span>
          <span className="block text-xs font-medium text-muted-foreground">{body}</span>
        </span>
      </label>
      <span className="flex shrink-0 items-center gap-2">
        <span className={cn("w-7 text-right text-xs font-bold", checked ? "text-foreground" : "text-muted-foreground")}>
          {checked ? "On" : "Off"}
        </span>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </span>
    </div>
  );
}
