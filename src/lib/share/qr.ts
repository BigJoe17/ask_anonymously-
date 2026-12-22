import QRCode from "qrcode";

export type QrOptions = {
  /** Module colour. */
  dark?: string;
  /** Background colour; "#0000" for transparent. */
  light?: string;
  /** Quiet zone, in modules. */
  margin?: number;
};

/**
 * A QR code as an SVG data URL. Works on the server (next/og cards) and in the
 * browser. Error correction "M" survives screenshots and recompression on
 * stories while keeping the code scannable at small sizes.
 */
export async function qrSvgDataUrl(text: string, { dark = "#1E1433", light = "#FFFFFF", margin = 1 }: QrOptions = {}) {
  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin,
    color: { dark, light },
  });
  const base64 =
    typeof Buffer !== "undefined" ? Buffer.from(svg).toString("base64") : btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${base64}`;
}

/** "https://askly.app/u/joe" → "askly.app/u/joe" for display. */
export function displayUrl(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
