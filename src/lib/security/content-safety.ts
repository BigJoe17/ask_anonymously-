/**
 * Content safety checks that run on every submitted message, on the server.
 *
 * Two different outcomes, on purpose:
 *   - Dangerous links are REJECTED: there's no legitimate reason to send
 *     someone a javascript: URL or a bare-IP download link anonymously.
 *   - Abusive language is FLAGGED, not rejected: word lists can't read
 *     context ("I'd kill for your hair"), so a false positive must not silently
 *     eat a real message. Flagged messages reach the recipient hidden behind a
 *     warning they can choose to open, and can still be reported.
 *
 * This is a heuristic first line, not a moderation system. Reports, blocks,
 * rate limits and CAPTCHA remain the main defences.
 */

export type LinkVerdict = { ok: true } | { ok: false; reason: string };

const LINK_REJECTED = "That link isn't allowed. Remove it and try again.";

// Anything that looks like a link, with or without a scheme.
const CANDIDATE = /\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s<>"']+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s<>"']*)?/gi;

// Script-capable schemes, even without "//" (javascript:alert(1)).
const DANGEROUS_SCHEME = /\b(?:javascript|vbscript|data|file|blob)\s*:/i;

// Shorteners hide the destination, which is the point of phishing links.
const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "ow.ly",
  "t.ly", "tiny.cc", "buff.ly", "rebrand.ly", "s.id", "v.gd", "shorte.st", "adf.ly", "bl.ink",
  "lnkd.in", "trib.al", "qr.ae", "clck.ru", "u.to", "x.co",
]);

// Executables and installers.
const RISKY_EXTENSION = /\.(?:exe|scr|msi|bat|cmd|com|pif|vbs|jar|apk|dmg|pkg|ps1|hta|lnk)(?:[?#]|$)/i;

const IPV4_HOST = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function hostOf(candidate: string): { host: string; hasCredentials: boolean; path: string } | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) ? candidate : `http://${candidate}`;
  try {
    const url = new URL(withScheme);
    return {
      host: url.hostname.toLowerCase(),
      hasCredentials: Boolean(url.username || url.password),
      path: url.pathname,
    };
  } catch {
    return null;
  }
}

/** Rejects links that are dangerous regardless of context. */
export function checkLinks(content: string): LinkVerdict {
  if (DANGEROUS_SCHEME.test(content)) return { ok: false, reason: LINK_REJECTED };

  for (const candidate of content.match(CANDIDATE) ?? []) {
    const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(candidate)?.[1]?.toLowerCase();
    if (scheme && scheme !== "http" && scheme !== "https") return { ok: false, reason: LINK_REJECTED };

    const parsed = hostOf(candidate);
    if (!parsed) continue;
    const { host, hasCredentials, path } = parsed;

    if (hasCredentials) return { ok: false, reason: LINK_REJECTED }; // https://paypal.com@evil.example
    if (IPV4_HOST.test(host) || host.startsWith("[")) return { ok: false, reason: LINK_REJECTED };
    if (host.split(".").some((label) => label.startsWith("xn--"))) return { ok: false, reason: LINK_REJECTED };
    if (SHORTENERS.has(host.replace(/^www\./, ""))) {
      return { ok: false, reason: "Shortened links aren't allowed. Paste the full link instead." };
    }
    if (RISKY_EXTENSION.test(path)) return { ok: false, reason: LINK_REJECTED };
  }
  return { ok: true };
}

// --- Abuse detection ------------------------------------------------------------

/**
 * Undo the usual filter dodges: leetspeak, repeated letters, and
 * separators between letters ("k.y.s", "f u c k").
 */
export function normalizeForMatching(content: string): string {
  return content
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0@4]/g, (c) => (c === "0" ? "o" : "a"))
    .replace(/(?<=\w)[1!|](?=\w)|1/g, "i")
    .replace(/3/g, "e")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t")
    .replace(/\b(\w)(?:[\s.*_-]+(\w)\b)+/g, (m) => m.replace(/[\s.*_-]+/g, "")) // "k y s" → "kys"
    .replace(/(\w)\1{2,}/g, "$1$1") // "fuuuuck" → "fuuck"
    .replace(/\s+/g, " ");
}

/**
 * Phrases that are abusive whatever the context: threats, urging self-harm,
 * slurs and degrading sexual remarks. Kept deliberately short; each entry
 * matches whole words in the normalised text.
 */
const ABUSE_PATTERNS: readonly RegExp[] = [
  // Telling someone to harm themselves.
  /\bkys\b/, /\bkill (?:your ?self|urself|yaself)\b/, /\b(?:go|just) (?:die|hang yourself)\b/,
  /\bhope you (?:die|get (?:raped|killed|cancer))\b/, /\bnobody would miss you\b/, /\bend your life\b/,
  // Threats.
  /\bi(?:'?m| am| will|'?ll) (?:going to |gonna )?(?:kill|hurt|stab|shoot|rape|find) (?:you|u)\b/,
  /\bi know where you live\b/, /\byou(?:'re| are) dead\b/, /\bwatch your back\b/,
  // Slurs.
  /\bn[i1]gg(?:a|er|uh)s?\b/, /\bfagg?(?:ot)?s?\b/, /\btrann(?:y|ie)s?\b/, /\bretard(?:ed|s)?\b/,
  /\bchinks?\b/, /\bspics?\b/, /\bkikes?\b/, /\bwetbacks?\b/, /\bdykes?\b/,
  // Directed insults and sexual harassment.
  /\b(?:you|u|ur|you'?re) (?:a |an |such a )?(?:fucking |stupid |dumb )?(?:whore|slut|cunt|bitch|skank)s?\b/,
  /\bfuck (?:you|u|off)\b/, /\bsend (?:me )?nudes\b/, /\bsuck my\b/, /\bshow (?:me )?your (?:tits|boobs|dick|nudes)\b/,
];

export type AbuseVerdict = { flagged: boolean; matches: number };

/** Flags messages that are likely abusive. Never rejects. */
export function detectAbuse(content: string): AbuseVerdict {
  const text = normalizeForMatching(content);
  // Also try with every doubled letter squeezed to one, so "fuuuck" matches
  // "fuck" while "kill" and "slurs" with real double letters still match above.
  const squeezed = text.replace(/(\w)\1+/g, "$1");
  let matches = 0;
  for (const pattern of ABUSE_PATTERNS) if (pattern.test(text) || pattern.test(squeezed)) matches += 1;
  return { flagged: matches > 0, matches };
}
