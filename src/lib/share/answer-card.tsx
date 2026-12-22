import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { displayUrl, qrSvgDataUrl } from "./qr";
import { CARD_THEMES, type CardTheme } from "./themes";

export { parseCardTheme, type CardTheme } from "./themes";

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
  /** The prompt the sender was answering ("What do you admire about me?"), if any. */
  prompt?: string | null;
  question: string;
  answer?: string | null;
  /** null leaves the handle off the card (the QR then points to the home page). */
  username: string | null;
  /** Absolute URL of the profile; printed on the card and encoded in its QR code. */
  link: string;
};

export type ProfileCardContent = {
  username: string;
  displayName: string;
  bio?: string | null;
  link: string;
};

// Neo-brutalist palette, matching globals.css (Satori has no CSS variables).
const PAPER = "#FFF4E0";
const INK = "#111111";
const MUTED = "#4A4540";
const LILAC = "#A388EE";
const SUN = "#FFD23F";

/** Thick black outline plus a hard, unblurred offset shadow. */
function brutal(border: number, offset: number, shadow: string = INK) {
  return { border: `${border}px solid ${INK}`, boxShadow: `${offset}px ${offset}px 0 ${shadow}` };
}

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
  { name: "Display", file: "archivo-black-latin-400-normal.woff", weight: 400 },
  { name: "Body", file: "space-grotesk-latin-500-normal.woff", weight: 500 },
  { name: "Body", file: "space-grotesk-latin-700-normal.woff", weight: 700 },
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
export async function renderAnswerCard(
  content: CardContent,
  format: CardFormat,
  init?: ResponseInit,
  theme: CardTheme = "lilac",
) {
  if (format === "og") return render(<OgCard {...content} />, format, init);
  const qr = await qrSvgDataUrl(content.link);
  return render(<StoryCard {...content} qr={qr} theme={theme} />, format, init);
}

/** A prompt ("What's one thing you admire about me?") as a story poster. */
export async function renderPromptCard(
  content: ProfileCardContent & { prompt: string; kicker?: string | null },
  theme: CardTheme = "lilac",
  init?: ResponseInit,
) {
  const qr = await qrSvgDataUrl(content.link, { margin: 0 });
  return render(<PromptCard {...content} qr={qr} theme={theme} />, "story", init);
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

function Wordmark({ size, inverted = false }: { size: number; inverted?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        backgroundColor: inverted ? PAPER : INK,
        color: inverted ? INK : PAPER,
        fontFamily: DISPLAY,
        fontSize: size,
        padding: `${Math.round(size * 0.18)}px ${Math.round(size * 0.4)}px`,
        borderRadius: Math.round(size * 0.25),
      }}
    >
      ASKLY
    </div>
  );
}

function StoryCard({ prompt, question, answer, username, link, qr, theme }: CardContent & { qr: string; theme: CardTheme }) {
  const t = CARD_THEMES[theme];
  const p = prompt ? tidy(prompt) : null;
  const promptSize = p ? fitFontSize(p, [[50, 42], [100, 37], [200, 32]], 30) : 0;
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
        backgroundColor: t.bg,
        padding: "130px 80px 120px",
        fontFamily: BODY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", width: "100%" }}>
        <Wordmark size={52} inverted={t.onBg !== INK} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", width: "100%", alignItems: "center" }}>
        {/* Question card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            borderRadius: 44,
            backgroundColor: "#FFFFFF",
            ...brutal(7, 18, t.shadow),
          }}
        >
          {p ? (
            // The question they were answering, so the card reads on its own.
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: INK,
                borderRadius: "36px 36px 0 0",
                color: PAPER,
                padding: "30px 44px 34px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  color: SUN,
                  fontSize: 26,
                  fontWeight: 700,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                }}
              >
                {username ? "I asked" : "the question"}
              </div>
              <div
                style={{
                  display: "flex",
                  marginTop: 10,
                  fontSize: promptSize,
                  fontWeight: 700,
                  lineHeight: 1.25,
                  wordBreak: "break-word",
                }}
              >
                {p}
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                backgroundColor: INK,
                borderRadius: "36px 36px 0 0",
                color: PAPER,
                fontSize: 32,
                fontWeight: 700,
                letterSpacing: 2,
                padding: "26px 44px",
                textTransform: "uppercase",
              }}
            >
              send me anonymous messages!
            </div>
          )}
          <div
            style={{
              display: "flex",
              fontFamily: DISPLAY,
              fontSize: questionSize,
              lineHeight: 1.2,
              padding: "56px 52px 64px",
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
              alignSelf: "flex-end",
              marginTop: 56,
              maxWidth: "88%",
              borderRadius: 40,
              backgroundColor: PAPER,
              fontSize: answerSize,
              fontWeight: 700,
              lineHeight: 1.3,
              padding: "40px 48px",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              ...brutal(7, 14, t.shadow),
            }}
          >
            {a}
          </div>
        ) : null}
      </div>

      <QrFooter qr={qr} link={link} username={username} shadow={t.shadow} />
    </div>
  );
}

/** White panel: QR code + "scan to ask me anything" + the handle, for stories. */
function QrFooter({ qr, link, username, shadow }: { qr: string; link: string; username: string | null; shadow?: string }) {
  const host = displayUrl(link).split("/")[0];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 32,
        width: "100%",
        borderRadius: 36,
        backgroundColor: "#FFFFFF",
        padding: 24,
        ...brutal(7, 12, shadow),
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img>, not next/image */}
      <img src={qr} width={168} height={168} alt="" />
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 600 }}>
        <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>
          {username ? "scan to ask me anything" : "get your own anonymous messages"}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 4,
            fontFamily: DISPLAY,
            fontSize: username ? fitFontSize(username, [[14, 52], [20, 44]], 36) : 52,
          }}
        >
          {username ? `@${username}` : "ASKLY"}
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
        backgroundColor: LILAC,
        padding: "130px 80px 120px",
        fontFamily: BODY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", width: "100%" }}>
        <Wordmark size={52} />
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          borderRadius: 52,
          backgroundColor: "#FFFFFF",
          padding: "64px 60px 60px",
          ...brutal(8, 20),
        }}
      >
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700, textTransform: "uppercase", letterSpacing: 2 }}>
          send
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 8,
            fontFamily: DISPLAY,
            fontSize: nameSize,
            textAlign: "center",
            lineHeight: 1.1,
          }}
        >
          {displayName}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 18,
            backgroundColor: SUN,
            border: `5px solid ${INK}`,
            borderRadius: 16,
            padding: "6px 22px",
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          anonymous messages
        </div>

        <div style={{ display: "flex", marginTop: 52, padding: 26, borderRadius: 32, ...brutal(6, 12) }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img> */}
          <img src={qr} width={460} height={460} alt="" />
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 44,
            fontFamily: DISPLAY,
            fontSize: fitFontSize(displayUrl(link), [[28, 42], [36, 34], [46, 28]], 24),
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

      <div
        style={{
          display: "flex",
          backgroundColor: INK,
          color: PAPER,
          borderRadius: 20,
          padding: "16px 32px",
          fontSize: 32,
          fontWeight: 700,
        }}
      >
        no names. no judgement. just vibes.
      </div>
    </div>
  );
}

function PromptCard({
  displayName,
  username,
  link,
  qr,
  prompt,
  kicker,
  theme,
}: ProfileCardContent & { qr: string; prompt: string; kicker?: string | null; theme: CardTheme }) {
  const t = CARD_THEMES[theme];
  const p = tidy(prompt);
  const promptSize = fitFontSize(p, [[40, 76], [70, 66], [110, 56], [160, 48]], 42);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: t.bg,
        padding: "130px 80px 120px",
        fontFamily: BODY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center" }}>
        <Wordmark size={52} inverted={t.onBg !== INK} />
        {kicker ? (
          <div
            style={{
              display: "flex",
              maxWidth: 560,
              backgroundColor: SUN,
              border: `5px solid ${INK}`,
              borderRadius: 18,
              padding: "8px 20px",
              fontSize: 28,
              fontWeight: 700,
              textAlign: "right",
            }}
          >
            {kicker}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          borderRadius: 48,
          backgroundColor: "#FFFFFF",
          ...brutal(8, 20, t.shadow),
        }}
      >
        <div
          style={{
            display: "flex",
            backgroundColor: INK,
            borderRadius: "40px 40px 0 0",
            color: PAPER,
            fontSize: 32,
            fontWeight: 700,
            letterSpacing: 2,
            padding: "26px 48px",
            textTransform: "uppercase",
          }}
        >
          {`${displayName} asks`}
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: DISPLAY,
            fontSize: promptSize,
            lineHeight: 1.15,
            padding: "60px 56px 40px",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {p}
        </div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            margin: "0 56px 60px",
            backgroundColor: SUN,
            border: `5px solid ${INK}`,
            borderRadius: 16,
            padding: "6px 22px",
            fontSize: 34,
            fontWeight: 700,
          }}
        >
          answer anonymously
        </div>
      </div>

      <QrFooter qr={qr} link={link} username={username} shadow={t.shadow} />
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
        backgroundColor: PAPER,
        padding: "52px 64px",
        fontFamily: BODY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" }}>
        <div style={{ display: "flex" }}>
          <Wordmark size={36} />
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex" }}>
            <div
              style={{
                display: "flex",
                backgroundColor: SUN,
                border: `4px solid ${INK}`,
                borderRadius: 12,
                padding: "4px 16px",
                fontSize: 28,
                fontWeight: 700,
              }}
            >
              send me anonymous messages
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 18, fontFamily: DISPLAY, fontSize: nameSize, lineHeight: 1.05 }}>
            {displayName}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 14,
              color: MUTED,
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
        <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>@{username}</div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          borderRadius: 32,
          backgroundColor: LILAC,
          padding: 24,
          ...brutal(5, 12),
        }}
      >
        <div style={{ display: "flex", backgroundColor: "#FFFFFF", border: `4px solid ${INK}`, borderRadius: 20, padding: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders <img> */}
          <img src={qr} width={270} height={270} alt="" />
        </div>
        <div style={{ display: "flex", marginTop: 14, fontSize: 24, fontWeight: 700 }}>scan to ask me</div>
      </div>
    </div>
  );
}

function OgCard({ prompt, question, answer, username }: CardContent) {
  const p = prompt ? tidy(prompt) : null;
  const q = tidy(question);
  const a = answer ? tidy(answer) : null;
  // With a prompt on top there is less room, so the message gets two lines.
  const questionSize = fitFontSize(q, p ? [[40, 40], [90, 32]] : [[40, 50], [90, 40], [160, 32]], 26);
  const questionLines = p && a ? 2 : 3;
  const answerSize = a ? fitFontSize(a, [[80, 30], [180, 26]], 22) : 0;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: LILAC,
        padding: "44px 64px 48px",
        fontFamily: BODY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Wordmark size={36} />
        <div
          style={{
            display: "flex",
            backgroundColor: "#FFFFFF",
            border: `4px solid ${INK}`,
            borderRadius: 9999,
            padding: "4px 20px",
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          @{username}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          borderRadius: 32,
          backgroundColor: "#FFFFFF",
          overflow: "hidden",
          ...brutal(5, 12),
        }}
      >
        {p ? (
          <div
            style={{
              display: "flex",
              backgroundColor: INK,
              color: PAPER,
              padding: "14px 40px",
              fontSize: 24,
              fontWeight: 700,
              lineHeight: 1.3,
              maxHeight: 24 * 1.3 * 2 + 28,
              overflow: "hidden",
              wordBreak: "break-word",
            }}
          >
            {`Q: ${p}`}
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            backgroundColor: a ? SUN : "#FFFFFF",
            borderBottom: a ? `5px solid ${INK}` : "none",
            padding: "30px 40px",
            fontFamily: DISPLAY,
            fontSize: questionSize,
            lineHeight: 1.25,
            maxHeight: questionSize * 1.25 * questionLines + 60,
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
              padding: "24px 40px 28px",
              fontSize: answerSize,
              fontWeight: 700,
              lineHeight: 1.35,
              maxHeight: answerSize * 1.35 * 3 + 52,
              overflow: "hidden",
              wordBreak: "break-word",
            }}
          >
            {a}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", fontSize: 26, fontWeight: 700 }}>Send @{username} an anonymous message</div>
    </div>
  );
}
