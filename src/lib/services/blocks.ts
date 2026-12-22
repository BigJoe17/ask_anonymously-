import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { anonymousBlockIdentifier, userBlockIdentifier } from "@/lib/security/hashing";

export type BlockOutcome =
  | { ok: true; alreadyBlocked: boolean }
  | { ok: false; code: "not_found" | "unavailable"; message: string };

function excerpt(text: string, max = 60) {
  const single = text.replace(/\s+/g, " ").trim();
  return single.length > max ? `${single.slice(0, max - 1)}…` : single;
}

/**
 * Blocks the sender of a message the user received. The caller must already
 * have verified that `userId` is the authenticated recipient.
 *
 * Identified senders are blocked by account. Anonymous senders are blocked by
 * a recipient-scoped identifier derived from their salted IP hash, which is
 * best-effort: a sender on a new network can get through, and people sharing
 * a network may be blocked together.
 */
export async function blockSenderOfMessage(userId: string, messageId: string): Promise<BlockOutcome> {
  const admin = createAdminClient();

  const { data: message, error } = await admin
    .from("messages")
    .select("id, recipient_id, sender_id, sender_mode, content")
    .eq("id", messageId)
    .eq("recipient_id", userId)
    .maybeSingle();
  if (error) throw new Error(`block lookup failed: ${error.message}`);
  if (!message) return { ok: false, code: "not_found", message: "Message not found." };

  let identifier: string;
  let blockedUserId: string | null = null;
  let label: string;

  if (message.sender_mode === "identified" && message.sender_id) {
    identifier = userBlockIdentifier(message.sender_id);
    blockedUserId = message.sender_id;
    const { data: sender } = await admin.from("profiles").select("username").eq("id", message.sender_id).maybeSingle();
    label = sender ? `@${sender.username}` : "Deleted account";
  } else {
    const { data: meta } = await admin
      .from("message_sender_meta")
      .select("ip_hash")
      .eq("message_id", message.id)
      .maybeSingle();
    if (!meta?.ip_hash) {
      return {
        ok: false,
        code: "unavailable",
        message: "We can't block this sender: the message is too old. You can still delete or report it.",
      };
    }
    identifier = anonymousBlockIdentifier(meta.ip_hash, userId);
    label = `Anonymous · “${excerpt(message.content)}”`;
  }

  const { error: insertError } = await admin.from("blocks").insert({
    blocker_id: userId,
    blocked_identifier: identifier,
    blocked_user_id: blockedUserId,
    label: label.slice(0, 120),
  });

  if (insertError) {
    if (insertError.code === "23505") return { ok: true, alreadyBlocked: true };
    throw new Error(`block insert failed: ${insertError.message}`);
  }
  return { ok: true, alreadyBlocked: false };
}
