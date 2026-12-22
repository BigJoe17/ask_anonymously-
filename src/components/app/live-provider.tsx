"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type MessageInsert = { id: string };
type Listener<T> = (payload: T) => void;

type LiveContextValue = {
  userId: string | null;
  /** Unread message count, or null while loading. */
  unread: number | null;
  /** Unread notification count, or null while loading. */
  unreadNotifications: number | null;
  refreshUnread: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  subscribeToNewMessages: (listener: Listener<MessageInsert>) => () => void;
  subscribeToNotifications: (listener: Listener<void>) => () => void;
};

const LiveContext = createContext<LiveContextValue | null>(null);

/**
 * One Supabase Realtime channel per signed-in session. postgres_changes
 * respects RLS, so this only ever receives the user's own messages and
 * notifications. The channel is removed when the provider unmounts.
 */
export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number | null>(null);
  const messageListeners = useRef(new Set<Listener<MessageInsert>>());
  const notificationListeners = useRef(new Set<Listener<void>>());

  const refreshUnread = useCallback(async () => {
    if (!userId) return;
    const { count } = await createClient()
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .eq("is_read", false);
    setUnread(count ?? 0);
  }, [userId]);

  const refreshNotifications = useCallback(async () => {
    if (!userId) return;
    const { count } = await createClient()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_read", false);
    setUnreadNotifications(count ?? 0);
  }, [userId]);

  // Resolve the signed-in user on the client (for UI only; the server enforces access).
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUserId(data.session?.user.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    (async () => {
      // Ensure the realtime socket carries the user's JWT so RLS applies.
      await supabase.realtime.setAuth();
      if (cancelled) return;
      // Load the initial counts.
      void refreshUnread();
      void refreshNotifications();
      channel = supabase
        .channel(`live:${userId}:${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${userId}` },
          (payload) => {
            void refreshUnread();
            const id = (payload.new as { id?: string }).id;
            if (id) for (const listener of messageListeners.current) listener({ id });
          },
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "messages", filter: `recipient_id=eq.${userId}` },
          () => void refreshUnread(),
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          () => {
            void refreshNotifications();
            for (const listener of notificationListeners.current) listener();
          },
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          () => void refreshNotifications(),
        )
        .subscribe();
    })();

    // Catch up after the tab was in the background (sockets may have been throttled).
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshUnread();
        void refreshNotifications();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, refreshUnread, refreshNotifications]);

  const subscribeToNewMessages = useCallback((listener: Listener<MessageInsert>) => {
    messageListeners.current.add(listener);
    return () => void messageListeners.current.delete(listener);
  }, []);

  const subscribeToNotifications = useCallback((listener: Listener<void>) => {
    notificationListeners.current.add(listener);
    return () => void notificationListeners.current.delete(listener);
  }, []);

  const value = useMemo(
    () => ({
      userId,
      unread,
      unreadNotifications,
      refreshUnread,
      refreshNotifications,
      subscribeToNewMessages,
      subscribeToNotifications,
    }),
    [userId, unread, unreadNotifications, refreshUnread, refreshNotifications, subscribeToNewMessages, subscribeToNotifications],
  );

  return <LiveContext value={value}>{children}</LiveContext>;
}

export function useLive() {
  const ctx = use(LiveContext);
  if (!ctx) throw new Error("useLive must be used inside <LiveProvider>");
  return ctx;
}

/** Run a callback whenever a new message arrives for the signed-in user. */
export function useNewMessages(callback: Listener<MessageInsert>) {
  const { subscribeToNewMessages } = useLive();
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  });
  useEffect(() => subscribeToNewMessages((p) => ref.current(p)), [subscribeToNewMessages]);
}
