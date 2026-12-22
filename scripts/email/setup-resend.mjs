#!/usr/bin/env node
/**
 * Points the hosted Supabase project's auth emails at Resend SMTP, then pushes
 * the branded templates.
 *
 *   npm run email:setup -- --dry-run   # check everything, change nothing
 *   npm run email:setup                # apply
 *
 * Needs in .env.local:
 *   RESEND_API_KEY=re_...                    (Resend → API Keys)
 *   EMAIL_FROM="ASKLY <hello@yourdomain.com>" (an address on a domain verified in Resend)
 *
 * Only SMTP and email-rate-limit fields are changed. Like push.mjs, it reads the
 * current auth config and sends only fields that exist there.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const dryRun = process.argv.includes("--dry-run");

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "")]),
  );
}

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

const env = { ...readEnvFile(path.join(root, ".env.local")), ...process.env };
const apiKey = env.RESEND_API_KEY;
const from = env.EMAIL_FROM;
if (!apiKey) fail("RESEND_API_KEY is missing from .env.local. Create one at https://resend.com/api-keys.");
if (!apiKey.startsWith("re_")) fail("RESEND_API_KEY doesn't look like a Resend key (they start with re_).");
if (!from) fail('EMAIL_FROM is missing from .env.local, e.g. EMAIL_FROM="ASKLY <hello@yourdomain.com>".');

const fromMatch = from.match(/^\s*(?:(.*?)\s*<\s*([^>\s]+@[^>\s]+)\s*>|([^\s<>]+@[^\s<>]+))\s*$/);
if (!fromMatch) fail(`EMAIL_FROM "${from}" isn't a valid sender. Use "Name <address@domain>".`);
const senderName = (fromMatch[1] || "ASKLY").trim();
const senderEmail = (fromMatch[2] || fromMatch[3]).toLowerCase();
const senderDomain = senderEmail.split("@")[1];

// --- 1. Check the key and the sending domain with Resend ---------------------
const domainsRes = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${apiKey}` } });
if (domainsRes.status === 401 || domainsRes.status === 403) {
  const body = await domainsRes.json().catch(() => ({}));
  if (body?.name === "restricted_api_key") {
    console.log("• Resend key is send-only, so the domain can't be checked here. Make sure it's verified in Resend.");
  } else {
    fail("Resend rejected the API key. Check RESEND_API_KEY.");
  }
} else if (!domainsRes.ok) {
  fail(`Couldn't reach Resend (${domainsRes.status}).`);
} else {
  const { data = [] } = await domainsRes.json();
  const domain = data.find((d) => d.name === senderDomain);
  if (senderDomain === "resend.dev") {
    console.log(
      "! Sending from resend.dev only delivers to your own Resend account email. Fine for testing;\n" +
        "  verify your own domain before real users sign up.",
    );
  } else if (!domain) {
    fail(
      `${senderDomain} isn't added in Resend. Add it at https://resend.com/domains, set the DNS records it shows,\n` +
        `  wait for "Verified", then run this again. Domains in this account: ${data.map((d) => d.name).join(", ") || "none"}.`,
    );
  } else if (domain.status !== "verified") {
    fail(`${senderDomain} is in Resend but its status is "${domain.status}". Finish the DNS setup and try again.`);
  } else {
    console.log(`✓ Resend key works and ${senderDomain} is verified.`);
  }
}

// --- 2. Configure Supabase SMTP ---------------------------------------------------
const tokenFile = path.join(os.homedir(), ".supabase", "access-token");
const token = env.SUPABASE_ACCESS_TOKEN || (existsSync(tokenFile) ? readFileSync(tokenFile, "utf8").trim() : "");
const linkedRef = path.join(root, "supabase/.temp/project-ref");
const ref =
  env.SUPABASE_PROJECT_REF ||
  (existsSync(linkedRef) ? readFileSync(linkedRef, "utf8").trim() : "") ||
  env.NEXT_PUBLIC_SUPABASE_URL?.match(/^https:\/\/([^.]+)\.supabase\.co/)?.[1];
if (!token) fail("No Supabase access token. Run `npx supabase login` or set SUPABASE_ACCESS_TOKEN.");
if (!ref) fail("No project ref. Run `npx supabase link` or set SUPABASE_PROJECT_REF.");

const api = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
const current = await fetch(api, { headers });
if (!current.ok) fail(`Reading Supabase auth config failed: ${current.status} ${await current.text()}`);
const config = await current.json();

const desired = {
  smtp_host: "smtp.resend.com",
  smtp_port: "465",
  smtp_user: "resend",
  smtp_pass: apiKey,
  smtp_admin_email: senderEmail,
  smtp_sender_name: senderName,
  // Supabase caps auth emails at 2/hour without custom SMTP; Resend's free tier allows far more.
  rate_limit_email_sent: Math.max(Number(config.rate_limit_email_sent) || 0, 100),
};

const patch = {};
const unknown = [];
for (const [field, value] of Object.entries(desired)) {
  if (!(field in config)) unknown.push(field);
  else if (String(config[field] ?? "") !== String(value)) patch[field] = value;
}
if (unknown.length) fail(`Supabase's auth config has no ${unknown.join(", ")}; the API may have changed. Nothing was changed.`);

const shown = Object.keys(patch).map((f) => `  • ${f}${f === "smtp_pass" ? " (your Resend key)" : ` → ${patch[f]}`}`);
console.log(`Supabase project ${ref}: ${shown.length ? `${shown.length} SMTP field(s) to update` : "SMTP already set"}`);
if (shown.length) console.log(shown.join("\n"));

if (dryRun) {
  console.log("\nDry run: nothing changed. Templates that would be pushed next:");
  spawnSync(process.execPath, [path.join(import.meta.dirname, "push.mjs"), "--dry-run"], { stdio: "inherit" });
  process.exit(0);
}

if (Object.keys(patch).length) {
  const res = await fetch(api, { method: "PATCH", headers, body: JSON.stringify(patch) });
  if (!res.ok) fail(`Updating Supabase SMTP failed: ${res.status} ${await res.text()}`);
  console.log("✓ Supabase now sends auth emails through Resend.");
}

// --- 3. Push the branded templates (allowed now that custom SMTP is on) ---------
const push = spawnSync(process.execPath, [path.join(import.meta.dirname, "push.mjs")], { stdio: "inherit" });
process.exit(push.status ?? 1);
