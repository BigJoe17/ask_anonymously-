#!/usr/bin/env node
/**
 * Builds ASKLY's Supabase Auth email templates from one shared layout.
 *
 *   node scripts/email/build.mjs      → writes supabase/templates/*.html
 *
 * Email clients are hostile to modern CSS, so the layout uses tables, inline
 * styles, a bulletproof button, a hidden preheader, a plain-text fallback link
 * and dark-mode-aware colours. The neo-brutalist "hard shadow" is drawn with
 * thicker right/bottom borders, since many clients drop box-shadow.
 * Go template variables ({{ .TokenHash }} etc.) are filled in by Supabase.
 *
 * Links use the token-hash flow to /auth/confirm, so they work even when the
 * email is opened on a different device from the one that started the flow.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "../../supabase/templates");

const BRAND = {
  lilac: "#A388EE",
  sun: "#FFD23F",
  ink: "#111111",
  muted: "#4A4540",
  page: "#FFF4E0",
};
/** Black outline with a hard offset "shadow" on the right and bottom. */
const BOX = (w = 3, shadow = 7) =>
  `border:${w}px solid ${BRAND.ink}; border-right-width:${shadow}px; border-bottom-width:${shadow}px;`;
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;

/** Link to the app's confirm route with the token hash. */
const confirmUrl = (type, next) =>
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}${next ? `&next=${next}` : ""}`;

function button(href, label) {
  // Bulletproof: VML for Outlook on Windows, a padded <a> everywhere else.
  return `
<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin:28px auto 8px;">
  <tr>
    <td align="center" bgcolor="${BRAND.sun}" style="border-radius:12px; background:${BRAND.sun}; ${BOX(3, 6)}">
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:54px;v-text-anchor:middle;width:270px;" arcsize="20%" strokecolor="${BRAND.ink}" strokeweight="3px" fillcolor="${BRAND.sun}">
        <center style="color:${BRAND.ink};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center>
      </v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-->
      <a href="${href}" target="_blank" class="btn"
         style="display:inline-block; padding:16px 34px; font-family:${FONT}; font-size:16px; font-weight:800; line-height:20px; color:${BRAND.ink}; text-decoration:none; text-transform:uppercase; letter-spacing:0.5px; border-radius:10px;">
        ${label}
      </a>
      <!--<![endif]-->
    </td>
  </tr>
</table>`;
}

function codeBox(code) {
  return `
<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin:28px auto 8px;">
  <tr>
    <td align="center" class="code" bgcolor="${BRAND.sun}"
        style="border-radius:14px; ${BOX(3, 6)} padding:18px 32px; font-family:'SFMono-Regular', Menlo, Consolas, monospace; font-size:32px; font-weight:700; letter-spacing:10px; color:${BRAND.ink};">
      ${code}
    </td>
  </tr>
</table>`;
}

function fallbackLink(href) {
  return `
<p class="muted" style="margin:24px 0 0; font-family:${FONT}; font-size:13px; line-height:20px; color:${BRAND.muted};">
  Button not working? Copy and paste this link into your browser:<br>
  <a href="${href}" style="color:${BRAND.ink}; text-decoration:underline; word-break:break-all;">${href}</a>
</p>`;
}

function layout({ title, preheader, emoji, heading, intro, action, footnote }) {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${title}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    body { margin:0 !important; padding:0 !important; width:100% !important; }
    a { text-decoration:none; }
    @media screen and (max-width:600px) {
      .container { width:100% !important; }
      .px { padding-left:24px !important; padding-right:24px !important; }
      .h1 { font-size:26px !important; line-height:32px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .page { background:#1B1724 !important; }
      .card { background:#26202F !important; }
      .text, .h1 { color:#F4EAD6 !important; }
      .muted { color:#C9BFAE !important; }
      .muted a { color:#F4EAD6 !important; }
      .divider { border-color:#4A4157 !important; }
    }
  </style>
</head>
<body class="page" style="margin:0; padding:0; background:${BRAND.page};">
  <!-- Preheader: the preview line shown next to the subject in the inbox. -->
  <div style="display:none; font-size:1px; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden; mso-hide:all;">
    ${preheader}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" class="page" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${BRAND.page}" style="background:${BRAND.page};">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" class="container" width="560" border="0" cellpadding="0" cellspacing="0" style="width:560px; max-width:560px;">

          <!-- Header band -->
          <tr>
            <td align="center" bgcolor="${BRAND.lilac}"
                style="background:${BRAND.lilac}; border:3px solid ${BRAND.ink}; border-right-width:7px; border-bottom:0; border-radius:20px 20px 0 0; padding:32px 24px 28px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center">
                <tr>
                  <td bgcolor="${BRAND.ink}" style="background:${BRAND.ink}; border-radius:8px; padding:6px 14px; font-family:${FONT}; font-size:24px; font-weight:900; letter-spacing:0.5px; color:${BRAND.page};">ASKLY</td>
                </tr>
              </table>
              <div style="font-family:${FONT}; font-size:13px; font-weight:800; text-transform:uppercase; letter-spacing:1px; color:${BRAND.ink}; margin-top:10px;">Ask anything. Say anything.</div>
              <div style="font-size:44px; line-height:44px; margin-top:20px;">${emoji}</div>
            </td>
          </tr>

          <!-- Body card -->
          <tr>
            <td class="card px" bgcolor="#ffffff" style="background:#ffffff; ${BOX()} border-radius:0 0 20px 20px; padding:36px 48px 40px;">
              <h1 class="h1" style="margin:0 0 14px; font-family:${FONT}; font-size:28px; line-height:34px; font-weight:900; text-transform:uppercase; color:${BRAND.ink}; text-align:center;">
                ${heading}
              </h1>
              <p class="text" style="margin:0; font-family:${FONT}; font-size:16px; line-height:25px; color:${BRAND.ink}; text-align:center;">
                ${intro}
              </p>
              ${action}
              ${
                footnote
                  ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-top:32px;">
                <tr><td class="divider" style="border-top:3px dashed ${BRAND.ink}; padding-top:20px;">
                  <p class="muted" style="margin:0; font-family:${FONT}; font-size:13px; line-height:20px; color:${BRAND.muted};">${footnote}</p>
                </td></tr>
              </table>`
                  : ""
              }
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:24px 24px 0;">
              <p class="muted" style="margin:0; font-family:${FONT}; font-size:12px; line-height:18px; color:${BRAND.muted};">
                You're receiving this because of activity on your ASKLY account.<br>
                <a href="{{ .SiteURL }}" style="color:${BRAND.ink}; font-weight:800; text-decoration:underline;">Open ASKLY</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

const IGNORE = "If you didn't request this, you can safely ignore this email. Nothing will change.";

/** subject + html per Supabase template key. */
const TEMPLATES = {
  confirmation: {
    subject: "Confirm your ASKLY account ✨",
    html: () => {
      const url = confirmUrl("email", "/dashboard");
      return layout({
        title: "Confirm your email",
        preheader: "One tap and your anonymous inbox is live.",
        emoji: "💌",
        heading: "You're almost in!",
        intro: "Confirm your email to activate your ASKLY link and start receiving anonymous messages from your friends.",
        action: button(url, "Confirm my email") + fallbackLink(url),
        footnote: `This link expires in 1 hour. ${IGNORE}`,
      });
    },
  },
  recovery: {
    subject: "Reset your ASKLY password",
    html: () => {
      const url = confirmUrl("recovery");
      return layout({
        title: "Reset your password",
        preheader: "Choose a new password for your ASKLY account.",
        emoji: "🔑",
        heading: "Reset your password",
        intro: "We got a request to reset the password for <strong>{{ .Email }}</strong>. Tap below to choose a new one.",
        action: button(url, "Choose a new password") + fallbackLink(url),
        footnote: `This link expires in 1 hour and can only be used once. ${IGNORE}`,
      });
    },
  },
  email_change: {
    subject: "Confirm your new email for ASKLY",
    html: () => {
      const url = confirmUrl("email_change", "/settings");
      return layout({
        title: "Confirm email change",
        preheader: "Confirm the change to your ASKLY sign-in email.",
        emoji: "📬",
        heading: "Confirm your email change",
        intro:
          "You asked to change your ASKLY email from <strong>{{ .Email }}</strong> to <strong>{{ .NewEmail }}</strong>. Confirm to finish.",
        action: button(url, "Confirm email change") + fallbackLink(url),
        footnote:
          "If you didn't ask for this, don't click the link. Change your password in Settings to keep your account safe.",
      });
    },
  },
  magic_link: {
    subject: "Your ASKLY sign-in link",
    html: () => {
      const url = confirmUrl("magiclink", "/dashboard");
      return layout({
        title: "Sign in to ASKLY",
        preheader: "Your one-tap sign-in link is here.",
        emoji: "🪄",
        heading: "Sign in to ASKLY",
        intro: "Tap the button below to sign in. No password needed.",
        action: button(url, "Sign me in") + fallbackLink(url),
        footnote: `This link expires in 1 hour and can only be used once. ${IGNORE}`,
      });
    },
  },
  invite: {
    subject: "You've been invited to ASKLY 🎉",
    html: () => {
      const url = confirmUrl("invite", "/dashboard");
      return layout({
        title: "You're invited",
        preheader: "Claim your anonymous inbox on ASKLY.",
        emoji: "🎉",
        heading: "You've been invited!",
        intro: "Someone invited you to ASKLY, where friends can send you anonymous messages and questions. Accept to claim your link.",
        action: button(url, "Accept invite") + fallbackLink(url),
        footnote: IGNORE,
      });
    },
  },
  reauthentication: {
    subject: "Your ASKLY verification code",
    html: () =>
      layout({
        title: "Verification code",
        preheader: "Use this code to confirm it's you.",
        emoji: "🛡️",
        heading: "Confirm it's you",
        intro: "Enter this code in ASKLY to continue:",
        action: codeBox("{{ .Token }}"),
        footnote: `The code expires soon. Never share it with anyone, including people claiming to be from ASKLY. ${IGNORE}`,
      }),
  },
};

/** Security notices (sent after the fact; no action links). */
const NOTIFICATIONS = {
  password_changed: {
    subject: "Your ASKLY password was changed",
    html: () =>
      layout({
        title: "Password changed",
        preheader: "Your ASKLY password was just changed.",
        emoji: "✅",
        heading: "Your password was changed",
        intro: "The password for <strong>{{ .Email }}</strong> was just changed.",
        action: button("{{ .SiteURL }}/login", "Go to ASKLY"),
        footnote:
          "If this wasn't you, reset your password right away from the login page using “Forgot password?” and review your account.",
      }),
  },
  email_changed: {
    subject: "Your ASKLY email was changed",
    html: () =>
      layout({
        title: "Email changed",
        preheader: "The sign-in email on your ASKLY account changed.",
        emoji: "📨",
        heading: "Your email was changed",
        intro:
          "The sign-in email for your ASKLY account was changed from <strong>{{ .OldEmail }}</strong> to <strong>{{ .Email }}</strong>.",
        action: button("{{ .SiteURL }}/login", "Go to ASKLY"),
        footnote: "If this wasn't you, contact us immediately by replying to this email.",
      }),
  },
};

mkdirSync(OUT, { recursive: true });
const manifest = { templates: {}, notifications: {} };
for (const [group, entries] of [
  ["templates", TEMPLATES],
  ["notifications", NOTIFICATIONS],
]) {
  for (const [key, { subject, html }] of Object.entries(entries)) {
    const file = `${group === "notifications" ? "notification_" : ""}${key}.html`;
    writeFileSync(path.join(OUT, file), html());
    manifest[group][key] = { subject, file };
  }
}
writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote ${Object.keys(TEMPLATES).length + Object.keys(NOTIFICATIONS).length} templates to ${path.relative(process.cwd(), OUT)}`);
