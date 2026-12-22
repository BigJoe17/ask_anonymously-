"use client";

import { useEffect, useState } from "react";
import { BellRingIcon, Loader2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enablePush, getPushStatus, resyncPush } from "@/lib/push/client";

const DISMISSED = "askly:push-prompt-dismissed";

/**
 * Dashboard nudge to turn on notifications. Shown only where it can work and
 * hasn't been turned on or dismissed. Also re-links an existing subscription
 * to the signed-in account.
 */
export function PushPrompt() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getPushStatus()
      .then((status) => {
        if (status === "on") void resyncPush();
        if (live && status === "off" && !localStorage.getItem(DISMISSED)) setShow(true);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (!show) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED, "1");
    setShow(false);
  };

  const enable = async () => {
    setBusy(true);
    const res = await enablePush().catch(() => ({ ok: false as const, message: "Couldn't turn on notifications." }));
    setBusy(false);
    if (res.ok) {
      toast.success("Notifications on. We'll tell you when a message arrives.");
      setShow(false);
    } else {
      toast.error(res.message);
      if ("status" in res && res.status === "denied") setShow(false);
    }
  };

  return (
    <section className="relative flex flex-col gap-4 rounded-2xl border-2 border-[#111] bg-blush p-5 text-[#111] shadow-nb sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl border-2 border-[#111] bg-white">
        <BellRingIcon className="size-6" />
      </span>
      <div className="flex-1 pr-8 sm:pr-0">
        <h2 className="text-base">Never miss a message</h2>
        <p className="text-sm font-medium">Get a ping on this device when someone sends you something.</p>
      </div>
      <Button onClick={enable} disabled={busy} className="border-[#111] bg-[#111] text-[#fff4e0] shadow-none">
        {busy ? <Loader2Icon className="animate-spin" /> : null} Turn on
      </Button>
      <button
        type="button"
        onClick={dismiss}
        className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg outline-none hover:bg-white/50 focus-visible:ring-3 focus-visible:ring-[#111]/40"
        aria-label="Dismiss"
      >
        <XIcon className="size-4" />
      </button>
    </section>
  );
}
