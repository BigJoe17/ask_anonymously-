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

export function getTurnstileSecretKey(): string | undefined {
  return process.env.TURNSTILE_SECRET_KEY || undefined;
}
