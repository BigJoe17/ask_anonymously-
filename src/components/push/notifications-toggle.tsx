"use client";

import { useEffect, useState } from "react";
import { BellIcon, BellOffIcon, Loader2Icon, ShareIcon } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { disablePush, enablePush, getPushStatus, type PushStatus } from "@/lib/push/client";

const HELP: Partial<Record<PushStatus, React.ReactNode>> = {
  unsupported: "This browser can't show notifications. Try Chrome, Firefox, Edge or Safari.",
  unconfigured: "Notifications aren't switched on for ASKLY yet.",
  denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
  "needs-install": (
    <>
      On iPhone and iPad, tap <ShareIcon className="inline size-3.5 align-[-2px]" aria-label="Share" /> then{" "}
      <strong>Add to Home Screen</strong>, open ASKLY from your home screen and turn this on there.
    </>
  ),
};

/** On/off switch for new-message notifications on this device. */
export function NotificationsToggle() {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getPushStatus()
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus("unsupported"));
    return () => {
      live = false;
    };
  }, []);

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      const res: { ok: true } | { ok: false; status?: PushStatus; message: string } = next
        ? await enablePush()
        : await disablePush();
      if (res.ok) {
        setStatus(next ? "on" : "off");
        toast.success(next ? "Notifications on. We'll tell you when a message arrives." : "Notifications off on this device");
      } else {
        if (res.status) setStatus(res.status);
        toast.error(res.message);
      }
    } catch {
      toast.error("Couldn't change notifications. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const available = status === "on" || status === "off";
  const help = HELP[status];

  return (
    <div className="space-y-3">
      <label className="flex items-center justify-between gap-4 rounded-xl border-2 px-4 py-3">
        <span className="flex items-start gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border-2 border-[#111] bg-secondary text-[#111]">
            {status === "on" ? <BellIcon className="size-4" /> : <BellOffIcon className="size-4" />}
          </span>
          <span>
            <span className="block text-sm font-bold">New message alerts on this device</span>
            <span className="block text-xs font-medium text-muted-foreground">
              We only say a message arrived, never what it says or who sent it.
            </span>
          </span>
        </span>
        {status === "loading" || busy ? (
          <Loader2Icon className="size-5 shrink-0 animate-spin" aria-label="Loading" />
        ) : (
          <Switch
            checked={status === "on"}
            disabled={!available}
            onCheckedChange={toggle}
            aria-label="New message alerts on this device"
          />
        )}
      </label>
      {help ? <p className="rounded-xl border-2 border-dashed px-4 py-3 text-sm font-medium">{help}</p> : null}
    </div>
  );
}
