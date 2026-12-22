"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { BellIcon, CheckCheckIcon, MessageCircleIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { timeAgo } from "@/lib/format";
import type { AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

const COPY: Record<AppNotification["type"], { title: string; icon: typeof BellIcon; href: string }> = {
  new_message: { title: "New message in your inbox", icon: MessageCircleIcon, href: "/inbox" },
  report_reviewed: { title: "A report you made was reviewed", icon: ShieldCheckIcon, href: "/inbox" },
};

export function NotificationBell() {
  const { userId, unreadNotifications, refreshNotifications } = useLive();
  const [items, setItems] = useState<AppNotification[] | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await createClient()
      .from("notifications")
      .select("id, type, message_id, is_read, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(8);
    setItems(
      (data ?? []).map((n) => ({
        id: n.id,
        type: n.type,
        messageId: n.message_id,
        isRead: n.is_read,
        createdAt: n.created_at,
      })),
    );
  }, [userId]);

  const markAllRead = async () => {
    if (!userId) return;
    // RLS restricts this update to the user's own notifications.
    await createClient().from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
    setItems((prev) => prev?.map((n) => ({ ...n, isRead: true })) ?? null);
    void refreshNotifications();
  };

  return (
    <DropdownMenu onOpenChange={(open) => open && void load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Notifications">
          <BellIcon className="size-[18px]" />
          {unreadNotifications ? (
            <span className="absolute top-1.5 right-1.5 size-2 rounded-full border-2 border-[#111] bg-blush" />
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between">
          <DropdownMenuLabel>Notifications</DropdownMenuLabel>
          {unreadNotifications ? (
            <Button variant="ghost" size="xs" onClick={markAllRead} className="mr-1 text-xs">
              <CheckCheckIcon /> Mark all read
            </Button>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {items === null ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up ✨</p>
        ) : (
          items.map((n) => {
            const copy = COPY[n.type];
            return (
              <DropdownMenuItem key={n.id} asChild>
                <Link href={copy.href} className="items-start gap-3 py-2">
                  <span
                    className={cn(
                      "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border-2 border-border",
                      n.isRead ? "bg-muted text-muted-foreground" : "border-[#111] bg-primary text-[#111]",
                    )}
                  >
                    <copy.icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", !n.isRead && "font-bold")}>{copy.title}</span>
                    <span className="block text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                  </span>
                </Link>
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
