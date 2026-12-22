import { createHash, createHmac } from "node:crypto";

/** Keyed hash: values cannot be reversed or brute-forced without the secret. */
export function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

/** Normalise content so trivially varied copies count as duplicates. */
export function contentFingerprint(content: string): string {
  const normalized = content.toLowerCase().replace(/\s+/g, " ").replace(/[^\p{L}\p{N} ]/gu, "").trim();
  return sha256(normalized);
}

/**
 * Block identifier for an anonymous sender, scoped to one recipient. Derived
 * from the (already secret-keyed) IP hash so recipients never see it and two
 * recipients' identifiers for the same sender cannot be correlated.
 */
export function anonymousBlockIdentifier(ipHash: string, recipientId: string): string {
  return `anon:${sha256(`${ipHash}:${recipientId}`)}`;
}

export function userBlockIdentifier(userId: string): string {
  return `user:${userId}`;
}
