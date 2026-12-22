import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * Renders shareable question/answer cards as PNGs with next/og (Satori).
 * Satori supports flexbox and inline styles only: every element with more than
 * one child needs `display: flex`, and there are no CSS variables or classes.
 * The sender is never part of the card.
 */

export const CARD_FORMATS = {
  /** Instagram/TikTok/Snapchat stories. */
  story: { width: 1080, height: 1920 },
  /** Open Graph / link previews. */
  og: { width: 1200, height: 630 },
} as const;

export type CardFormat = keyof typeof CARD_FORMATS;

export type CardContent = {
  question: string;
  answer?: string | null;
  username: string;
};

// Brand gradient, approximating the oklch values in globals.css (Satori has no oklch).
const GRADIENT = "linear-gradient(135deg, #A855F7 0%, #6D3BEB 50%, #E25BB8 100%)";
const INK = "#1E1433";
const MUTED = "#6B5E86";

/** Shrinks type as text gets longer so long questions still fit. */
export function fitFontSize(text: string, sizes: Array<[maxChars: number, size: number]>, min: number): number {
  const length = [...text].length;
  for (const [maxChars, size] of sizes) if (length <= maxChars) return size;
  return min;
}

/** Collapses runs of blank lines and trims, so pasted spacing can't blow out the layout. */
export function tidy(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// The app's own typefaces (SIL OFL, see assets/fonts). Latin subsets keep the
// bundle small; other scripts fall back to next/og's built-in font.
const FONT_FILES = [
  { name: "Display", file: "bricolage-grotesque-latin-700-normal.woff", weight: 700 },
  { name: "Display", file: "bricolage-grotesque-latin-800-normal.woff", weight: 800 },
  { name: "Body", file: "geist-latin-500-normal.woff", weight: 500 },
  { name: "Body", file: "geist-latin-600-normal.woff", weight: 600 },
] as const;

let fontsPromise: ReturnType<typeof loadFonts> | null = null;

function loadFonts() {
  return Promise.all(
    FONT_FILES.map(async ({ name, file, weight }) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(process.cwd(), "assets/fonts", file)),
    })),
  );
}

export async function renderAnswerCard(content: CardContent, format: CardFormat, init?: ResponseInit) {
  fontsPromise ??= loadFonts().catch((error) => {
    fontsPromise = null; // retry on the next render rather than caching a failure
    throw error;
  });
  const fonts = await fontsPromise;
  const size = CARD_FORMATS[format];
  const element = format === "story" ? <StoryCard {...content} /> : <OgCard {...content} />;
  return new ImageResponse(element, {
    ...size,
    fonts,
    headers: Object.fromEntries(new Headers(init?.headers).entries()),
    status: init?.status,
  });
}

const DISPLAY = "Display";
const BODY = "Body";

function Wordmark({ size, color = "#FFFFFF" }: { size: number; color?: string }) {
  return (
    <div style={{ display: "flex", fontFamily: DISPLAY, fontSize: size, fontWeight: 800, letterSpacing: -1, color }}>
      ASKLY
    </div>
  );
}

function StoryCard({ question, answer, username }: CardContent) {
  const q = tidy(question);
  const a = answer ? tidy(answer) : null;
  const questionSize = fitFontSize(q, [[40, 64], [90, 54], [160, 46], [260, 40]], 34);
  const answerSize = a ? fitFontSize(a, [[60, 50], [140, 44], [260, 38], [380, 34]], 30) : 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundImage: GRADIENT,
        padding: "140px 80px 120px",
        fontFamily: BODY,
      }}
    >
      <Wordmark size={56} />

      <div style={{ display: "flex", flexDirection: "column", width: "100%", alignItems: "center" }}>
        {/* Question card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            borderRadius: 56,
            backgroundColor: "#FFFFFF",
            boxShadow: "0 30px 60px -10px rgba(30, 20, 51, 0.35)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              backgroundImage: GRADIENT,
              borderRadius: "56px 56px 0 0",
              color: "#FFFFFF",
              fontSize: 34,
              fontWeight: 600,
              padding: "30px 40px",
            }}
          >
            send me anonymous messages!
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              textAlign: "center",
              color: INK,
              fontFamily: DISPLAY,
              fontSize: questionSize,
              fontWeight: 700,
              lineHeight: 1.2,
              padding: "64px 56px 72px",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {q}
          </div>
        </div>

        {/* Answer bubble */}
        {a ? (
          <div
            style={{
              display: "flex",
              marginTop: 48,
              width: "100%",
              borderRadius: 48,
              backgroundColor: "rgba(255, 255, 255, 0.16)",
              border: "3px solid rgba(255, 255, 255, 0.45)",
              color: "#FFFFFF",
              fontSize: answerSize,
              fontWeight: 600,
              lineHeight: 1.3,
              padding: "48px 52px",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {a}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ display: "flex", color: "rgba(255,255,255,0.85)", fontSize: 34, fontWeight: 600 }}>
          ask me anything
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 20,
            borderRadius: 999,
            backgroundColor: "#FFFFFF",
            color: INK,
            fontFamily: DISPLAY,
            fontSize: 40,
            fontWeight: 800,
            padding: "22px 48px",
          }}
        >
          askly · @{username}
        </div>
      </div>
    </div>
  );
}

function OgCard({ question, answer, username }: CardContent) {
  const q = tidy(question);
  const a = answer ? tidy(answer) : null;
  const questionSize = fitFontSize(q, [[40, 52], [90, 42], [160, 34]], 28);
  const answerSize = a ? fitFontSize(a, [[80, 30], [180, 26]], 22) : 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundImage: GRADIENT,
        padding: "48px 64px",
        fontFamily: BODY,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Wordmark size={40} />
        <div style={{ display: "flex", color: "rgba(255,255,255,0.9)", fontSize: 28, fontWeight: 600 }}>
          @{username}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          borderRadius: 36,
          backgroundColor: "#FFFFFF",
          padding: "36px 44px",
          boxShadow: "0 20px 40px -8px rgba(30, 20, 51, 0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            color: INK,
            fontFamily: DISPLAY,
            fontSize: questionSize,
            fontWeight: 700,
            lineHeight: 1.25,
            maxHeight: questionSize * 1.25 * 3,
            overflow: "hidden",
            wordBreak: "break-word",
          }}
        >
          {q}
        </div>
        {a ? (
          <div
            style={{
              display: "flex",
              marginTop: 20,
              color: MUTED,
              fontSize: answerSize,
              fontWeight: 500,
              lineHeight: 1.35,
              maxHeight: answerSize * 1.35 * 3,
              overflow: "hidden",
              wordBreak: "break-word",
            }}
          >
            {a}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", color: "rgba(255,255,255,0.9)", fontSize: 26, fontWeight: 600 }}>
        Send @{username} an anonymous message
      </div>
    </div>
  );
}
