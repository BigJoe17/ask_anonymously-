"use client";

import { CheckIcon } from "lucide-react";
import { CARD_THEMES, CARD_THEME_KEYS, type CardTheme } from "@/lib/share/themes";
import { cn } from "@/lib/utils";

/** Row of colour swatches for story-card backgrounds. */
export function ThemePicker({ value, onChange }: { value: CardTheme; onChange: (theme: CardTheme) => void }) {
  return (
    <div role="radiogroup" aria-label="Card colour" className="flex items-center justify-center gap-2.5">
      {CARD_THEME_KEYS.map((key) => {
        const theme = CARD_THEMES[key];
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={theme.label}
            title={theme.label}
            onClick={() => onChange(key)}
            style={{ backgroundColor: theme.bg, color: theme.onBg }}
            className={cn(
              "grid size-9 place-items-center rounded-full border-2 border-[#111] transition-transform duration-150 active:scale-90",
              active ? "scale-110 shadow-nb-sm" : "hover:scale-105",
            )}
          >
            {active ? <CheckIcon className="size-4" strokeWidth={3} /> : null}
          </button>
        );
      })}
    </div>
  );
}
