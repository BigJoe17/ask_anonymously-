import "server-only";
import { getHashSecret } from "@/lib/server-env";
import { hmac } from "./hashing";

/**
 * Best-effort client IP. On Vercel, x-real-ip / x-forwarded-for are set by the
 * platform. Returns null when unavailable (e.g. some local setups).
 */
export function getClientIp(headers: Headers): string | null {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || null;
}

/** Salted, keyed IP hash. Raw IP addresses are never stored. */
export function hashIp(ip: string | null): string | null {
  return ip ? hmac(getHashSecret(), `ip:${ip}`) : null;
}
