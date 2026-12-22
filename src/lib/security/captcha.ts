import "server-only";
import { getTurnstileSecretKey } from "@/lib/server-env";

export function isCaptchaEnabled(): boolean {
  return Boolean(getTurnstileSecretKey() && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

/**
 * Verifies a Cloudflare Turnstile token. When Turnstile is not configured,
 * verification is skipped (rate limiting and spam checks still apply).
 */
export async function verifyCaptcha(token: string | undefined, ip: string | null): Promise<boolean> {
  const secret = getTurnstileSecretKey();
  if (!secret || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) return true;
  if (!token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch (error) {
    console.error("[captcha] verification request failed", error);
    return false;
  }
}
