import "server-only";
import { after } from "next/server";
import type { z } from "zod";
import { newMessagePush, sendPushToUser } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { getApiContext } from "@/lib/auth/api";
import { verifyCaptcha } from "@/lib/security/captcha";
import { checkRateLimits, type RateLimitName } from "@/lib/security/rate-limit";
import { checkSpam } from "@/lib/security/spam";
import { checkLinks, detectAbuse } from "@/lib/security/content-safety";
import { getPrompt } from "@/lib/prompts";
import { anonymousBlockIdentifier, contentFingerprint, userBlockIdentifier } from "@/lib/security/hashing";
import { getClientIp, hashIp } from "@/lib/security/request-meta";
import type { sendMessageSchema } from "@/lib/validation/schemas";

export type SendMessageOutcome =
  | { ok: true }
  | {
      ok: false;
      code: "not_found" | "unauthorized" | "forbidden" | "rate_limited" | "captcha_failed" | "bad_request" | "conflict";
      message: string;
    };

/** Database error names raised by submit_message → user-facing outcome. */
const DB_ERRORS: Record<string, Exclude<SendMessageOutcome, { ok: true }>> = {
  recipient_not_found: { ok: false, code: "not_found", message: "That profile doesn't exist." },
  recipient_paused: { ok: false, code: "forbidden", message: "This person isn't accepting messages right now." },
  anonymous_disabled: {
    ok: false,
    code: "forbidden",
    message: "This person isn't accepting anonymous messages. Sign in to send one with your name.",
  },
  identified_disabled: { ok: false, code: "forbidden", message: "This person only accepts anonymous messages." },
  self_message: { ok: false, code: "bad_request", message: "You can't send a message to yourself." },
  duplicate_message: { ok: false, code: "conflict", message: "You already sent that message." },
};

/**
 * Validates and submits a message. Every decision about the recipient and the
 * sender's identity is made here on the server:
 *   - the recipient is resolved from the username, never from a client-sent id;
 *   - the sender is taken from the verified session, never from the body;
 *   - anonymous messages never carry a sender id, even when the visitor is signed in.
 */
export async function sendMessage(
  input: z.output<typeof sendMessageSchema>,
  headers: Headers,
): Promise<SendMessageOutcome> {
  // Honeypot filled in: pretend success so bots learn nothing.
  if (input.website) return { ok: true };

  const ip = getClientIp(headers);
  const ipHash = hashIp(ip);

  let senderId: string | null = null;
  if (input.mode === "identified") {
    const { user } = await getApiContext();
    if (!user) {
      return { ok: false, code: "unauthorized", message: "Sign in to send a message with your name." };
    }
    senderId = user.id;
  } else if (!(await verifyCaptcha(input.captchaToken, ip))) {
    return { ok: false, code: "captcha_failed", message: "Please complete the verification and try again." };
  }

  const spam = checkSpam(input.content);
  if (spam.spam) return { ok: false, code: "bad_request", message: spam.reason };

  const links = checkLinks(input.content);
  if (!links.ok) return { ok: false, code: "bad_request", message: links.reason };

  // Prompts are resolved from the server's catalogue; an unknown id is dropped
  // rather than rejected so an old shared link still delivers the message.
  const prompt = getPrompt(input.promptId);
  const abuse = detectAbuse(input.content);

  const admin = createAdminClient();
  const { data: recipient, error: lookupError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", input.username)
    .maybeSingle();
  if (lookupError) throw new Error(`recipient lookup failed: ${lookupError.message}`);
  if (!recipient) return DB_ERRORS.recipient_not_found;

  const checks: Array<[RateLimitName, string]> = [["receivePerRecipientMinute", recipient.id]];
  if (ipHash) {
    checks.push(["sendPerIpMinute", ipHash], ["sendPerIpHour", ipHash], [
      "sendPerIpRecipientHour",
      `${ipHash}:${recipient.id}`,
    ]);
  }
  if (senderId) checks.push(["sendPerUserMinute", senderId]);
  if (!(await checkRateLimits(checks))) {
    return { ok: false, code: "rate_limited", message: "You're sending messages too quickly. Try again in a bit." };
  }

  const blockIdentifiers: string[] = [];
  if (ipHash) blockIdentifiers.push(anonymousBlockIdentifier(ipHash, recipient.id));
  if (senderId) blockIdentifiers.push(userBlockIdentifier(senderId));

  const { data: messageId, error } = await admin.rpc("submit_message", {
    p_recipient_id: recipient.id,
    p_content: input.content,
    p_sender_mode: input.mode,
    p_sender_id: senderId,
    p_ip_hash: ipHash,
    p_content_hash: contentFingerprint(input.content),
    p_block_identifiers: blockIdentifiers,
    p_prompt_id: prompt?.id ?? null,
    p_prompt: prompt?.text ?? null,
    p_flagged: abuse.flagged,
  });

  if (error) {
    const known = Object.keys(DB_ERRORS).find((key) => error.message.includes(key));
    if (known) return DB_ERRORS[known];
    throw new Error(`submit_message failed: ${error.message}`);
  }

  // Opportunistic retention enforcement, in case pg_cron isn't enabled.
  if (Math.random() < 0.02) {
    void admin.rpc("purge_expired_abuse_metadata").then(({ error: purgeError }) => {
      if (purgeError) console.error("[retention] purge failed", purgeError.message);
    });
  }

  // A null id means the sender is blocked: no notification, and the response is
  // identical so blocks stay undetectable. The push runs after the response is
  // sent, so it can't change the response time either.
  if (messageId) {
    const recipientId = recipient.id;
    after(() => sendPushToUser(recipientId, newMessagePush(input.mode)));
  }
  return { ok: true };
}
