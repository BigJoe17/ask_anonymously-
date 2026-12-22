import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getHashSecret } from "@/lib/server-env";
import { hmac } from "./hashing";

export type RateLimitRule = { limit: number; windowSeconds: number };

/** Central place to tune limits. */
export const RATE_LIMITS = {
  /** Anonymous/identified sends from one IP, across all recipients. */
  sendPerIpMinute: { limit: 5, windowSeconds: 60 },
  sendPerIpHour: { limit: 40, windowSeconds: 3600 },
  /** One IP hammering the same recipient. */
  sendPerIpRecipientHour: { limit: 10, windowSeconds: 3600 },
  /** Identified sends per account. */
  sendPerUserMinute: { limit: 10, windowSeconds: 60 },
  /** Inbound volume per recipient (protects against coordinated floods). */
  receivePerRecipientMinute: { limit: 60, windowSeconds: 60 },
  reply: { limit: 30, windowSeconds: 60 },
  report: { limit: 20, windowSeconds: 3600 },
  block: { limit: 30, windowSeconds: 3600 },
  profileUpdate: { limit: 20, windowSeconds: 60 },
  /** Share-card image renders (CPU-heavy). */
  shareCard: { limit: 30, windowSeconds: 60 },
  accountDelete: { limit: 3, windowSeconds: 3600 },
  /** Turning notifications on/off for a device. */
  pushSubscription: { limit: 20, windowSeconds: 3600 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Records a hit against each (rule, subject) pair and returns false if any is
 * over its limit. Backed by Postgres so limits hold across serverless instances.
 * Subjects are HMAC'd so raw IPs/ids never reach the rate limit table.
 */
export async function checkRateLimits(checks: Array<[RateLimitName, string]>): Promise<boolean> {
  const admin = createAdminClient();
  const secret = getHashSecret();

  const results = await Promise.all(
    checks.map(async ([name, subject]) => {
      const rule = RATE_LIMITS[name];
      const { data, error } = await admin.rpc("rate_limit_hit", {
        p_key: hmac(secret, `rl:${name}:${subject}`),
        p_limit: rule.limit,
        p_window_seconds: rule.windowSeconds,
      });
      if (error) {
        // Fail closed: if the limiter is unavailable, refuse rather than allow floods.
        console.error("[rate-limit] check failed", error.message);
        return false;
      }
      return data === true;
    }),
  );

  return results.every(Boolean);
}
