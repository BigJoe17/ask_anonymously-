import type { Reaction } from "@/lib/validation/schemas";

/** Display metadata for message reactions (keys are what the database stores). */
export const REACTION_META: Record<Reaction, { emoji: string; label: string }> = {
  love: { emoji: "❤️", label: "Love" },
  laugh: { emoji: "😂", label: "Funny" },
  wow: { emoji: "😮", label: "Wow" },
  sad: { emoji: "🥲", label: "Touching" },
  fire: { emoji: "🔥", label: "Fire" },
  eyes: { emoji: "👀", label: "Interesting" },
};
