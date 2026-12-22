"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon, HomeIcon, InboxIcon, SettingsIcon, ShieldAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

const LINKS = [
  { href: "/dashboard", label: "Home", icon: HomeIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon, badge: true },
  { href: "/discover", label: "Discover", icon: CompassIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

const MOD_LINK = { href: "/moderation", label: "Moderation", icon: ShieldAlertIcon } as const;

function UnreadBadge({ className }: { className?: string }) {
  const { unread } = useLive();
  if (!unread) return null;
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#111] bg-blush px-1 text-[10px] font-bold text-[#111] animate-pop",
        className,
      )}
      aria-label={`${unread} unread`}
    >
      {unread > 99 ? "99+" : unread}
    </span>
  );
}

export function SidebarNav({ isModerator }: { isModerator: boolean }) {
  const pathname = usePathname();
  const links = isModerator ? [...LINKS, MOD_LINK] : LINKS;

  return (
    <nav aria-label="App" className="space-y-1">
      {links.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-[transform,box-shadow]",
              active
                ? "border-[#111] bg-secondary text-[#111] shadow-nb-sm"
                : "border-transparent hover:border-border hover:bg-background",
            )}
          >
            <link.icon className="size-[18px]" />
            <span className="flex-1">{link.label}</span>
            {"badge" in link && link.badge ? <UnreadBadge /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileTabBar({ isModerator }: { isModerator: boolean }) {
  const pathname = usePathname();
  const links = isModerator ? [...LINKS, MOD_LINK] : LINKS;

  return (
    <nav
      aria-label="App"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-card lg:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around px-2 pt-1.5">
        {links.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <li key={link.href} className="flex-1">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 rounded-xl border-2 py-1.5 text-[11px] font-bold transition-colors",
                  active ? "border-[#111] bg-secondary text-[#111]" : "border-transparent text-muted-foreground",
                )}
              >
                <span className="relative">
                  <link.icon className="size-[22px]" />
                  {"badge" in link && link.badge ? <UnreadBadge className="absolute -top-1.5 -right-3" /> : null}
                </span>
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
