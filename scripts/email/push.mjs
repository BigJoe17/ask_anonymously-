#!/usr/bin/env node
/**
 * Pushes the branded email templates (supabase/templates) to the hosted
 * Supabase project, and nothing else.
 *
 *   node scripts/email/push.mjs --dry-run   # show what would change
 *   node scripts/email/push.mjs             # apply
 *
 * `supabase config push` would also overwrite every other auth setting from
 * config.jsonc (site URL, confirmations, rate limits…) with local-dev values,
 * so this script PATCHes only template/subject fields via the Management API.
 * It reads the project's current auth config first and sends only fields that
 * already exist there, so a renamed API field is reported rather than guessed.
 *
 * Auth: SUPABASE_ACCESS_TOKEN, else the Supabase CLI login (~/.supabase/access-token).
 * Project: SUPABASE_PROJECT_REF, else the linked project, else NEXT_PUBLIC_SUPABASE_URL.
 */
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
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "")]),
  );
}

const env = { ...readEnvFile(path.join(root, ".env.local")), ...process.env };
const tokenFile = path.join(os.homedir(), ".supabase", "access-token");
const token = env.SUPABASE_ACCESS_TOKEN || (existsSync(tokenFile) ? readFileSync(tokenFile, "utf8").trim() : "");
const linkedRef = path.join(root, "supabase/.temp/project-ref");
const ref =
  env.SUPABASE_PROJECT_REF ||
  (existsSync(linkedRef) ? readFileSync(linkedRef, "utf8").trim() : "") ||
  env.NEXT_PUBLIC_SUPABASE_URL?.match(/^https:\/\/([^.]+)\.supabase\.co/)?.[1];

if (!token) throw new Error("No Supabase access token. Run `npx supabase login` or set SUPABASE_ACCESS_TOKEN.");
if (!ref) throw new Error("No project ref. Run `npx supabase link` or set SUPABASE_PROJECT_REF.");

const manifest = JSON.parse(readFileSync(path.join(root, "supabase/templates/manifest.json"), "utf8"));
const html = (file) => readFileSync(path.join(root, "supabase/templates", file), "utf8");

// Management API field names.
const desired = {};
for (const [key, { subject, file }] of Object.entries(manifest.templates)) {
  desired[`mailer_subjects_${key}`] = subject;
  desired[`mailer_templates_${key}_content`] = html(file);
}
for (const [key, { subject, file }] of Object.entries(manifest.notifications)) {
  desired[`mailer_notifications_${key}_enabled`] = true;
  desired[`mailer_subjects_${key}_notification`] = subject;
  desired[`mailer_templates_${key}_notification_content`] = html(file);
}

const api = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

const current = await fetch(api, { headers });
if (!current.ok) throw new Error(`Reading auth config failed: ${current.status} ${await current.text()}`);
const config = await current.json();

const patch = {};
const unknown = [];
for (const [field, value] of Object.entries(desired)) {
  if (!(field in config)) unknown.push(field);
  else if (config[field] !== value) patch[field] = value;
}

console.log(`Project ${ref}: ${Object.keys(patch).length} field(s) to update.`);
for (const field of Object.keys(patch)) console.log(`  • ${field}`);
if (unknown.length) console.log(`Skipped (not in this project's auth config):\n${unknown.map((f) => `  - ${f}`).join("\n")}`);
if (config.mailer_otp_exp != null) console.log(`Note: link/OTP expiry on the project is ${config.mailer_otp_exp}s.`);
if (!config.smtp_host) {
  console.log(
    "Note: no custom SMTP configured. Supabase's built-in sender is rate limited and meant for testing;\n" +
      "      set up SMTP (Authentication → Emails → SMTP Settings) before launch.",
  );
}

if (dryRun || Object.keys(patch).length === 0) process.exit(0);

const res = await fetch(api, { method: "PATCH", headers, body: JSON.stringify(patch) });
if (!res.ok) {
  const body = await res.text();
  if (body.includes("entitlement_required")) {
    console.error(
      "\nNothing was changed: Supabase only allows custom email templates on free-tier projects\n" +
        "once a custom SMTP provider is set up (or on a paid plan).\n" +
        `Add SMTP at https://supabase.com/dashboard/project/${ref}/auth/smtp, then run \`npm run email:push\` again.`,
    );
    process.exit(1);
  }
  throw new Error(`Updating auth config failed: ${res.status} ${body}`);
}
console.log("Templates updated.");
