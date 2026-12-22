import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { displayUrl, qrSvgDataUrl } from "./qr";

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
  /** Absolute URL of the profile; printed on the card and encoded in its QR code. */
  link: string;
};

export type ProfileCardContent = {
  username: string;
  displayName: string;
  bio?: string | null;
  link: string;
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

async function render(element: ReactElement, format: CardFormat, init?: ResponseInit) {
  fontsPromise ??= loadFonts().catch((error) => {
    fontsPromise = null; // retry on the next render rather than caching a failure
    throw error;
  });
  const fonts = await fontsPromise;
  return new ImageResponse(element, {
    ...CARD_FORMATS[format],
    fonts,
    headers: Object.fromEntries(new Headers(init?.headers).entries()),
    status: init?.status,
  });
}

/** A question (and optionally your answer) as a story or link-preview card. */
export async function renderAnswerCard(content: CardContent, format: CardFormat, init?: ResponseInit) {
  if (format === "og") return render(<OgCard {...content} />, format, init);
  const qr = await qrSvgDataUrl(content.link);
  return render(<StoryCard {...content} qr={qr} />, format, init);
}

/** "Send me anonymous messages" story poster built around a big QR code. */
export async function renderInviteCard(content: ProfileCardContent, init?: ResponseInit) {
  const qr = await qrSvgDataUrl(content.link, { margin: 0 });
  return render(<InviteCard {...content} qr={qr} />, "story", init);
}

/** Link preview for a profile (what WhatsApp, iMessage, X, etc. show). */
export async function renderProfileOgCard(content: ProfileCardContent, init?: ResponseInit) {
  const qr = await qrSvgDataUrl(content.link, { margin: 0 });
  return render(<ProfileOgCard {...content} qr={qr} />, "og", init);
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

function StoryCard({ question, answer, username, link, qr }: CardContent & { qr: string }) {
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

      <QrFooter qr={qr} link={link} username={username} />
    </div>
  );
}

/** White panel: QR code + "scan to ask me anything" + the link, for stories. */
function QrFooter({ qr, link, username }: { qr: string; link: string; username: string }) {
  const host = displayUrl(link).split("/")[0];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 32,
        borderRadius: 40,
        backgroundColor: "#FFFFFF",
        padding: "24px 44px 24px 24px",
        boxShadow: "0 24px 48px -12px rgba(30, 20, 51, 0.35)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img>, not next/image */}
      <img src={qr} width={168} height={168} alt="" style={{ borderRadius: 16 }} />
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 600 }}>
        <div style={{ display: "flex", color: MUTED, fontSize: 30, fontWeight: 600 }}>scan to ask me anything 👀</div>
        <div
          style={{
            display: "flex",
            marginTop: 4,
            color: INK,
            fontFamily: DISPLAY,
            fontSize: fitFontSize(username, [[14, 52], [20, 44]], 36),
            fontWeight: 800,
          }}
        >
          @{username}
        </div>
        <div style={{ display: "flex", marginTop: 2, color: MUTED, fontSize: 22, fontWeight: 500 }}>{host}</div>
      </div>
    </div>
  );
}

function InviteCard({ displayName, username, link, qr }: ProfileCardContent & { qr: string }) {
  const nameSize = fitFontSize(displayName, [[12, 76], [20, 64], [30, 52]], 44);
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
        padding: "130px 80px 120px",
        fontFamily: BODY,
      }}
    >
      <Wordmark size={56} />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          borderRadius: 64,
          backgroundColor: "#FFFFFF",
          padding: "72px 64px 64px",
          boxShadow: "0 30px 60px -10px rgba(30, 20, 51, 0.35)",
        }}
      >
        <div style={{ display: "flex", color: MUTED, fontSize: 36, fontWeight: 600 }}>send</div>
        <div
          style={{
            display: "flex",
            marginTop: 4,
            color: INK,
            fontFamily: DISPLAY,
            fontSize: nameSize,
            fontWeight: 800,
            textAlign: "center",
            lineHeight: 1.1,
          }}
        >
          {displayName}
        </div>
        <div style={{ display: "flex", marginTop: 10, color: MUTED, fontSize: 36, fontWeight: 600 }}>
          anonymous messages 💌
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 56,
            padding: 28,
            borderRadius: 40,
            border: "6px solid #EDE5FB",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img> */}
          <img src={qr} width={480} height={480} alt="" />
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 40,
            color: INK,
            fontFamily: DISPLAY,
            fontSize: fitFontSize(displayUrl(link), [[28, 44], [36, 36], [46, 30]], 26),
            fontWeight: 800,
            textAlign: "center",
            wordBreak: "break-all",
          }}
        >
          {displayUrl(link)}
        </div>
        <div style={{ display: "flex", marginTop: 8, color: MUTED, fontSize: 30, fontWeight: 500 }}>
          @{username} · scan or tap the link
        </div>
      </div>

      <div style={{ display: "flex", color: "rgba(255,255,255,0.9)", fontSize: 34, fontWeight: 600 }}>
        no names. no judgement. just vibes ✨
      </div>
    </div>
  );
}

function ProfileOgCard({ displayName, username, bio, qr }: ProfileCardContent & { qr: string }) {
  const nameSize = fitFontSize(displayName, [[14, 72], [22, 60], [32, 48]], 40);
  const tagline = bio ? tidy(bio).replace(/\s+/g, " ") : "Ask me anything, anonymously.";
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 48,
        backgroundImage: GRADIENT,
        padding: "56px 64px",
        fontFamily: BODY,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" }}>
        <Wordmark size={40} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", color: "rgba(255,255,255,0.9)", fontSize: 32, fontWeight: 600 }}>
            send me anonymous messages 💌
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 10,
              color: "#FFFFFF",
              fontFamily: DISPLAY,
              fontSize: nameSize,
              fontWeight: 800,
              lineHeight: 1.05,
            }}
          >
            {displayName}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 16,
              color: "rgba(255,255,255,0.85)",
              fontSize: 28,
              fontWeight: 500,
              lineHeight: 1.35,
              maxHeight: 28 * 1.35 * 2,
              overflow: "hidden",
            }}
          >
            {tagline}
          </div>
        </div>
        <div style={{ display: "flex", color: "#FFFFFF", fontSize: 28, fontWeight: 600 }}>@{username}</div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          borderRadius: 36,
          backgroundColor: "#FFFFFF",
          padding: 28,
          boxShadow: "0 24px 48px -12px rgba(30, 20, 51, 0.35)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img> */}
        <img src={qr} width={300} height={300} alt="" />
        <div style={{ display: "flex", marginTop: 14, color: MUTED, fontSize: 24, fontWeight: 600 }}>scan to ask me</div>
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
