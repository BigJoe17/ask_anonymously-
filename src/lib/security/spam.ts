/**
 * Lightweight, explainable spam heuristics. These complement rate limiting,
 * duplicate detection and CAPTCHA; they are not a content moderation system.
 */

const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|xyz|ru|tk|ly|gg|me|co)\b\S*/gi;

export type SpamVerdict = { spam: false } | { spam: true; reason: string };

export function checkSpam(content: string): SpamVerdict {
  const links = content.match(URL_PATTERN) ?? [];
  if (links.length > 1) {
    return { spam: true, reason: "Messages can include at most one link." };
  }

  // Long runs of a single character ("aaaaaaaaaaaaaaaaaaaaaaaa…").
  if (/(.)\1{29,}/u.test(content)) {
    return { spam: true, reason: "That message looks like spam." };
  }

  // The same word repeated many times.
  const words = content.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 12) {
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
    const max = Math.max(...counts.values());
    if (max / words.length > 0.6) {
      return { spam: true, reason: "That message looks like spam." };
    }
  }

  return { spam: false };
}
