import "server-only";
import webpush, { WebPushError } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVapidConfig } from "@/lib/server-env";

/** What the service worker receives. Kept generic on purpose (see newMessagePush). */
export type PushPayload = {
  title: string;
  body: string;
  /** Same-origin path to open when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other instead of stacking. */
  tag: string;
};

/**
 * The notification for a new message. It never includes the message text or
 * the sender: notifications show on lock screens and in notification history,
 * where anyone holding the phone could read them.
 */
export function newMessagePush(mode: "anonymous" | "identified"): PushPayload {
  return {
    title: mode === "anonymous" ? "New anonymous message" : "New message",
    body: "Someone sent you a message on ASKLY. Tap to read it.",
    url: "/inbox",
    tag: "askly-new-message",
  };
}

/** Push services answer 404/410 when a subscription is gone for good. */
function isExpired(error: unknown) {
  return error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410);
}

/**
 * Sends a push to every device the user subscribed. Never throws: a failed
 * notification must not fail the action that triggered it. Subscriptions the
 * push service reports as gone are deleted.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
  const vapid = getVapidConfig();
  if (!vapid) return { sent: 0, removed: 0 };

  try {
    const admin = createAdminClient();
    const { data: subs, error } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    if (!subs?.length) return { sent: 0, removed: 0 };

    const body = JSON.stringify(payload);
    const expired: string[] = [];
    const delivered: string[] = [];

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, body, {
            vapidDetails: vapid,
            TTL: 60 * 60 * 24, // keep trying for a day if the device is offline
            urgency: "normal",
            topic: payload.tag.slice(0, 32),
          });
          delivered.push(sub.id);
        } catch (err) {
          if (isExpired(err)) expired.push(sub.id);
          else console.error("[push] send failed", err instanceof WebPushError ? err.statusCode : err);
        }
      }),
    );

    if (expired.length) {
      const { error: deleteError } = await admin.from("push_subscriptions").delete().in("id", expired);
      if (deleteError) console.error("[push] cleanup failed", deleteError.message);
    }
    if (delivered.length) {
      const { error: touchError } = await admin
        .from("push_subscriptions")
        .update({ last_success_at: new Date().toISOString() })
        .in("id", delivered);
      if (touchError) console.error("[push] touch failed", touchError.message);
    }
    return { sent: delivered.length, removed: expired.length };
  } catch (err) {
    console.error("[push] failed", err instanceof Error ? err.message : err);
    return { sent: 0, removed: 0 };
  }
}
