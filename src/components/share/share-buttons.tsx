"use client";

import { useState } from "react";
import { CheckIcon, CircleDashedIcon, DownloadIcon, LinkIcon, Loader2Icon, MoreHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { FacebookIcon, InstagramIcon, SnapchatIcon, TelegramIcon, WhatsAppIcon, XIcon } from "./brand-icons";

export type ShareImage = {
  /** Same-origin URL that returns a PNG (e.g. /api/profile/card). */
  src: string;
  fileName: string;
};

type Props = {
  /** The link people should open. */
  url: string;
  /** Caption that goes with the link. */
  text: string;
  /** Optional story image: enables Instagram/Snapchat story sharing and saving. */
  image?: ShareImage;
  className?: string;
};

type Busy = "instagram" | "status" | "save" | "more" | null;

/**
 * One row of share targets. Platforms with a web share URL (WhatsApp, X,
 * Facebook, Telegram, Snapchat) open it directly. Instagram has no web share
 * URL, so the image goes through the device share sheet (where Instagram
 * Stories appears on phones), or is saved with the link copied for a Link sticker.
 * WhatsApp Status works the same way: there's no web URL that posts a status,
 * so the image goes through the share sheet ("My status") or is saved.
 *
 * Sharing to WhatsApp is not anonymous: friends see who shared the link. The
 * anonymity is in what people send back through ASKLY.
 */
export function ShareButtons({ url, text, image, className }: Props) {
  const [busy, setBusy] = useState<Busy>(null);
  const [copied, setCopied] = useState(false);

  const encoded = {
    url: encodeURIComponent(url),
    text: encodeURIComponent(text),
    both: encodeURIComponent(`${text} ${url}`),
    // WhatsApp keeps line breaks, and a link on its own line gets a preview.
    whatsapp: encodeURIComponent(`${text}\n\n${url}`),
  };

  /**
   * Opens a share URL in a new tab. "noopener" would make window.open return
   * null even on success, so the opener is cut by hand instead; that keeps a
   * blocked pop-up detectable, and then the message is copied as a fallback.
   */
  const open = (href: string, platform: string) => {
    const tab = window.open(href, "_blank");
    if (tab) {
      tab.opener = null;
      return;
    }
    void navigator.clipboard
      .writeText(`${text} ${url}`)
      .then(() =>
        toast.error(`Couldn't open ${platform}`, {
          description: "Your message and link are copied. Open the app and paste them.",
        }),
      )
      .catch(() => toast.error(`Couldn't open ${platform}. Allow pop-ups for this site and try again.`));
  };

  const copy = async (quiet = false) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      if (!quiet) toast.success("Link copied");
      return true;
    } catch {
      if (!quiet) toast.error("Couldn't copy. Select the link and copy it manually.");
      return false;
    }
  };

  const fetchImage = async (): Promise<File | null> => {
    if (!image) return null;
    const res = await fetch(image.src, { cache: "no-store" });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
      toast.error(res.status === 429 ? "Slow down a little and try again." : "Couldn't create the image.");
      return null;
    }
    return new File([await res.blob()], image.fileName, { type: "image/png" });
  };

  const save = (file: File) => {
    const href = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = href;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  const canShareFile = (file: File) => typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Sharing didn't work. Try saving the image instead.");
    } finally {
      setBusy(null);
    }
  };

  const shareToInstagram = () =>
    run("instagram", async () => {
      const file = await fetchImage();
      if (file && canShareFile(file)) {
        // Copy first so the link is ready for a Link sticker once Instagram opens.
        await copy(true);
        await navigator.share({ files: [file] });
        return;
      }
      if (file) save(file);
      const copiedNow = await copy(true);
      toast.success(file ? "Image saved" : "Link copied", {
        description: `Open Instagram → new Story → ${file ? "pick the image, then " : ""}add a Link sticker${
          copiedNow ? " and paste your link" : ""
        }. You can also put the link in your bio.`,
        duration: 8000,
      });
    });

  const shareToWhatsAppStatus = () =>
    run("status", async () => {
      const file = await fetchImage();
      if (!file) return;
      if (canShareFile(file)) {
        // The caption isn't always carried over, so have the link ready to paste.
        await copy(true);
        await navigator.share({ files: [file], text: `${text} ${url}` });
        return;
      }
      save(file);
      const copiedNow = await copy(true);
      toast.success("Image saved", {
        description: `Open WhatsApp → Updates → add a status → pick the image${
          copiedNow ? ", then paste your link in the caption" : ""
        }.`,
        duration: 9000,
      });
    });

  const saveImage = () =>
    run("save", async () => {
      const file = await fetchImage();
      if (!file) return;
      save(file);
      toast.success("Image saved. Add it to your story!");
    });

  const more = () =>
    run("more", async () => {
      if (typeof navigator.share !== "function") {
        await copy();
        return;
      }
      const file = await fetchImage();
      if (file && canShareFile(file)) await navigator.share({ files: [file], text: `${text} ${url}` });
      else await navigator.share({ text, url });
    });

  const targets: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    bg: string;
    onClick: () => void;
    busy?: boolean;
  }> = [
    {
      key: "whatsapp",
      label: "WhatsApp",
      icon: <WhatsAppIcon className="size-5" />,
      bg: "bg-[#25D366] text-white",
      onClick: () => open(`https://wa.me/?text=${encoded.whatsapp}`, "WhatsApp"),
    },
    ...(image
      ? [
          {
            key: "whatsapp-status",
            label: "WA Status",
            icon: <CircleDashedIcon className="size-5" strokeWidth={2.5} />,
            bg: "bg-[#128C7E] text-white",
            onClick: shareToWhatsAppStatus,
            busy: busy === "status",
          },
        ]
      : []),
    {
      key: "instagram",
      label: "Instagram",
      icon: <InstagramIcon className="size-5" />,
      bg: "bg-[linear-gradient(45deg,#F58529,#DD2A7B_45%,#8134AF_75%,#515BD4)] text-white",
      onClick: shareToInstagram,
      busy: busy === "instagram",
    },
    {
      key: "snapchat",
      label: "Snapchat",
      icon: <SnapchatIcon className="size-5" />,
      bg: "bg-[#FFFC00] text-black",
      onClick: () => open(`https://www.snapchat.com/scan?attachmentUrl=${encoded.url}`, "Snapchat"),
    },
    {
      key: "x",
      label: "X",
      icon: <XIcon className="size-4" />,
      bg: "bg-black text-white dark:bg-white dark:text-black",
      onClick: () => open(`https://x.com/intent/post?text=${encoded.text}&url=${encoded.url}`, "X"),
    },
    {
      key: "facebook",
      label: "Facebook",
      icon: <FacebookIcon className="size-5" />,
      bg: "bg-[#1877F2] text-white",
      onClick: () => open(`https://www.facebook.com/sharer/sharer.php?u=${encoded.url}`, "Facebook"),
    },
    {
      key: "telegram",
      label: "Telegram",
      icon: <TelegramIcon className="size-5" />,
      bg: "bg-[#26A5E4] text-white",
      onClick: () => open(`https://t.me/share/url?url=${encoded.url}&text=${encoded.text}`, "Telegram"),
    },
    {
      key: "copy",
      label: copied ? "Copied" : "Copy link",
      icon: copied ? <CheckIcon className="size-5" /> : <LinkIcon className="size-5" />,
      bg: "bg-muted text-foreground",
      onClick: () => void copy(),
    },
    ...(image
      ? [
          {
            key: "save",
            label: "Save image",
            icon: <DownloadIcon className="size-5" />,
            bg: "bg-muted text-foreground",
            onClick: saveImage,
            busy: busy === "save",
          },
        ]
      : []),
    {
      key: "more",
      label: "More",
      icon: <MoreHorizontalIcon className="size-5" />,
      bg: "bg-muted text-foreground",
      onClick: more,
      busy: busy === "more",
    },
  ];

  return (
    <ul className={cn("grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-5", className)} aria-label="Share to">
      {targets.map((t) => (
        <li key={t.key}>
          <button
            type="button"
            onClick={t.onClick}
            disabled={busy !== null}
            className="group flex w-full flex-col items-center gap-1.5 rounded-2xl p-1 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
          >
            <span
              className={cn(
                "grid size-12 place-items-center rounded-full shadow-sm transition-transform group-hover:scale-105 group-active:scale-95",
                t.bg,
              )}
            >
              {t.busy ? <Loader2Icon className="size-5 animate-spin" /> : t.icon}
            </span>
            <span className="truncate text-muted-foreground group-hover:text-foreground">{t.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
