/**
 * Story-card backgrounds people can pick. Client-safe (no server imports): the
 * share UI shows these as swatches, the card renderer paints with them, and the
 * key travels in the card URL as `?theme=`.
 */
export const CARD_THEMES = {
  lilac: { label: "Lilac", bg: "#A388EE", shadow: "#111111", onBg: "#111111" },
  sun: { label: "Sun", bg: "#FFD23F", shadow: "#111111", onBg: "#111111" },
  mint: { label: "Mint", bg: "#7FBC8C", shadow: "#111111", onBg: "#111111" },
  blush: { label: "Blush", bg: "#FF8FD0", shadow: "#111111", onBg: "#111111" },
  night: { label: "Night", bg: "#1B1724", shadow: "#A388EE", onBg: "#FFF4E0" },
} as const;

export type CardTheme = keyof typeof CARD_THEMES;

export const CARD_THEME_KEYS = Object.keys(CARD_THEMES) as CardTheme[];

export function parseCardTheme(value: string | null | undefined): CardTheme {
  return value && Object.hasOwn(CARD_THEMES, value) ? (value as CardTheme) : "lilac";
}
