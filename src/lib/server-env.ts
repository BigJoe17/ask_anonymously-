import "server-only";
import { MissingEnvError } from "@/lib/env";

/** Secret values. This module can only be imported from server code. */

export function getSupabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new MissingEnvError("SUPABASE_SECRET_KEY");
  return key;
}

/**
 * Secret used to HMAC IP addresses and rate-limit keys. Falls back to the
 * Supabase secret key so a separate value is optional.
 */
export function getHashSecret(): string {
  return process.env.ASKLY_HASH_SECRET || getSupabaseSecretKey();
}

/**
 * Web Push (VAPID) credentials, or null when push isn't configured. Push is
 * optional: without keys the app works and simply sends no notifications.
 */
export function getVapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  // Push services use the subject to contact the sender about problems.
  const subject = process.env.VAPID_SUBJECT || getSiteUrlForVapid();
  return { publicKey, privateKey, subject };
}

function getSiteUrlForVapid(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://askly.app";
  // VAPID requires an https: or mailto: subject; localhost isn't accepted by some push services.
  return site.startsWith("https://") ? site.replace(/\/+$/, "") : "https://askly.app";
}

export function getTurnstileSecretKey(): string | undefined {
  return process.env.TURNSTILE_SECRET_KEY || undefined;
}
