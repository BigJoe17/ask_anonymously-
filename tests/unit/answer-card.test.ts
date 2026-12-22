import { describe, expect, it } from "vitest";
import { CARD_FORMATS, fitFontSize, renderAnswerCard, tidy } from "@/lib/share/answer-card";

describe("answer card helpers", () => {
  it("shrinks the font as text grows", () => {
    const sizes: Array<[number, number]> = [[10, 60], [50, 40]];
    expect(fitFontSize("short", sizes, 20)).toBe(60);
    expect(fitFontSize("x".repeat(30), sizes, 20)).toBe(40);
    expect(fitFontSize("x".repeat(500), sizes, 20)).toBe(20);
  });

  it("counts emoji as single characters", () => {
    expect(fitFontSize("😀".repeat(10), [[10, 60]], 20)).toBe(60);
  });

  it("collapses blank-line runs and normalises newlines", () => {
    expect(tidy("  a\r\n\r\n\r\n\r\nb\n\n\n\nc  ")).toBe("a\n\nb\n\nc");
  });
});

describe("renderAnswerCard (real Satori render)", () => {
  // PNG signature: \x89PNG
  const isPng = (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;

  it.each([
    ["story", { question: "What's your favourite colour?", answer: "Purple, obviously.", username: "alice" }],
    ["story", { question: "x".repeat(300), answer: null, username: "alice" }],
    ["og", { question: "Line one\n\n\n\nline two", answer: "y".repeat(500), username: "alice" }],
  ] as const)("renders a %s PNG", async (format, content) => {
    const res = await renderAnswerCard(content, format, { headers: { "Cache-Control": "private, no-store" } });
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(isPng(bytes)).toBe(true);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    // IHDR width/height live at bytes 16-23.
    const view = new DataView(bytes.buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([CARD_FORMATS[format].width, CARD_FORMATS[format].height]);
  });
});
