# ASKLY

**Ask anything. Say anything.** ASKLY is an anonymous messaging and Q&A app. People sign up, claim a username and share their link (`/u/username`). Anyone can then send them messages, anonymously or with their name, and they read, answer, report or block from a private real-time inbox.

Built with Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS v4, shadcn/ui, Supabase (Postgres, Auth, Realtime, Storage) and Zod. Hosted on Vercel.

---

## Features

| Area | What's included |
| --- | --- |
| Auth | Email/password sign-up, login, logout, email verification, password reset, protected routes |
| Public profile `/u/[username]` | Avatar, name, bio, anonymous/identified toggle, send form, confirmation state. Answers are never listed here; they are only reachable through links the owner shares |
| Inbox `/inbox` | Live updates, unread indicators, All/Unread/Answered filters, pagination, reply (public or private), mark read/unread, delete, report, block, loading skeletons, empty states, confirmation dialogs |
| Notifications | Web Push alerts for new messages on phones and desktops (Android, desktop browsers, and iPhone/iPad once added to the home screen). Turned on from the dashboard prompt or **Settings → Notifications**. The alert only says a message arrived, never its text or sender. Installable as an app via the web manifest |
| Sharing | One-tap sharing to WhatsApp, Instagram, Snapchat, X, Facebook, Telegram, copy link or the device share sheet. Story cards (1080×1920) of a question, optionally with your answer, and a "send me anonymous messages" poster, both with a QR code to your profile; printable QR download; designed link previews for profiles and public answers (`/u/[username]/a/[id]`). Cards never show the sender |
| Emails | Branded HTML templates for every Supabase Auth email (confirm, reset, email change, magic link, invite, reauthentication code, security notices); see "Email templates" below |
| Dashboard `/dashboard` | Share link with copy/native share, live stats (total, unread, answered), recent messages |
| Settings `/settings` | Display name, username, bio, avatar upload, privacy (pause inbox, allow anonymous/identified, show answers), blocked senders, change password, delete account |
| Safety | Reports with moderator queue (`/moderation`), silent blocks, database-backed rate limits, spam heuristics, honeypot, duplicate detection, optional Cloudflare Turnstile CAPTCHA |
| UX | Purple/lavender brand, dark mode, mobile-first with bottom tab bar, accessible components, reduced-motion support |

---

## Architecture

```
src/
  app/
    page.tsx                 Landing page (static)
    (auth)/                  login, signup, forgot/reset password, check-email + server actions
    (app)/                   Signed-in shell: dashboard, inbox, settings, moderation
    u/[username]/            Public profile + send form
    auth/confirm, signout    Email-link landing and sign-out route handlers
    api/                     Route handlers (see API below)
  components/
    ui/                      shadcn/ui primitives
    app/ auth/ dashboard/ inbox/ landing/ moderation/ profile/ settings/ shared/ brand/
  lib/
    supabase/                server, browser, admin (secret key), public (cookie-less), proxy clients + DB types
    auth/                    Data Access Layer (getViewer/requireViewer), API auth, safe redirects
    services/                Business logic: send-message, inbox, blocks, public-profile
    security/                rate limiting, CAPTCHA, spam checks, hashing, request metadata
    share/answer-card.tsx    Story and Open Graph card rendering (next/og), fonts from assets/fonts
    validation/schemas.ts    All Zod schemas and limits
    api/                     Consistent response helpers + typed client fetch
  proxy.ts                   Session refresh + optimistic route protection
supabase/
  migrations/                Schema, RLS, functions, storage policies, answer sharing
  tests/                     pgTAP smoke tests (real Supabase)
tests/
  db/                        Full RLS/database suite on in-process Postgres (PGlite)
  api/                       Route-handler tests (auth, authorisation, validation, rate limits)
  unit/                      Validation, spam, hashing, redirect safety
```

**Rendering.** Cache Components is enabled. Pages render a static shell immediately and stream user-specific content inside `<Suspense>` boundaries, which double as loading skeletons. Public profiles are cached across visitors with `"use cache"` and invalidated by tag when a profile or public answer changes.

### API

All endpoints return `{ ok: true, data }` or `{ ok: false, error: { code, message, fields? } }`.

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/messages` | Optional (required for `identified`) | Send a message to `username` |
| `GET /api/messages?filter=&cursor=&limit=` | Required | List your inbox |
| `GET /api/messages/[id]` | Required | Get one of your messages |
| `PATCH /api/messages/[id]` | Required | `{ isRead }` |
| `DELETE /api/messages/[id]` | Required | Delete one of your messages |
| `POST /api/messages/[id]/reply` | Required | Create or update your reply `{ content, isPublic }` |
| `DELETE /api/messages/[id]/reply` | Required | Remove your reply |
| `GET /api/messages/[id]/card?answer=1` | Required | PNG story card of your message (`answer=1` adds your reply). Private, uncached, rate limited |
| `GET /api/profile/card` | Required | PNG "send me anonymous messages" story poster with a QR code. Private, uncached, rate limited |
| `POST /api/reports` | Required | `{ messageId, reason, details?, blockSender? }` |
| `PATCH /api/reports/[id]` | Moderator | `{ status, deleteMessage? }` |
| `POST /api/blocks` / `GET /api/blocks` | Required | Block a message's sender / list blocks |
| `DELETE /api/blocks/[id]` | Required | Unblock |
| `PATCH /api/profile` | Required | Update profile and privacy settings |
| `POST /api/push` / `DELETE /api/push` | Required | Turn new-message notifications on `{ endpoint, keys }` or off `{ endpoint }` for this browser. Rate limited |
| `DELETE /api/account` | Required | Delete account `{ confirmUsername }` |
| `GET /api/username?u=` | None | Username availability |

---

## Security model

- **RLS on every table.** Supabase grants broad default privileges to `anon`/`authenticated`, so the migration revokes them and grants back only specific columns and operations (for example recipients may update `messages.is_read` and nothing else).
- **Inbox isolation.** Only the recipient can read, update or delete a message. Anonymous visitors have no access to `messages` at all. Identified senders can't read messages they sent.
- **No client-side message inserts.** Messages are created only by `submit_message()`, which is executable by `service_role` alone. The server resolves the recipient from the **username** (never a client-sent id) and the sender from the **verified session** (never the request body). Anonymous messages never carry a sender id, even from signed-in visitors.
- **Secret key stays on the server.** `SUPABASE_SECRET_KEY` is read only in `server-only` modules and is never exposed to the browser.
- **Abuse metadata is restricted.** `message_sender_meta` stores an HMAC of the sender's IP (never the raw IP) plus a content fingerprint. No client role can read it. It's deleted after **30 days** by `purge_expired_abuse_metadata()` (scheduled via pg_cron when enabled, and also triggered opportunistically by the app). Recipients never see IPs, hashes or block identifiers.
- **Blocks are silent.** Messages from blocked senders are dropped and the sender gets the same success response. Anonymous blocks use a recipient-scoped identifier derived from the IP hash, so they're best-effort: a different network gets through, and people sharing a network may be blocked together.
- **Reports** snapshot the message content server-side (a trigger; clients can't forge it), so moderators can still review after the recipient deletes it.
- **Rate limits** are stored in Postgres, so they hold across serverless instances: per IP, per IP+recipient, per recipient, per user, and for replies, reports, blocks and profile changes. Keys are HMAC'd. The limiter fails closed.
- **Realtime** uses `postgres_changes`, which enforces the same SELECT policies, so clients only receive their own rows.
- **Not untraceable.** The app tells senders plainly that anonymous messages are private to the recipient but not untraceable.

---

## Setup

### Prerequisites

- Node.js 20.9+ (22 recommended)
- A Supabase project ([supabase.com](https://supabase.com)), or the Supabase CLI with Docker for local development

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2a. Hosted Supabase

1. Create a project. In **Project Settings → API Keys**, copy the **Project URL**, **publishable key** and **secret key** into `.env.local`.
2. Apply the migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npm run db:push        # runs `supabase db push --remote` (CLI 3.x pushes to the local stack unless told otherwise)
   ```
   Alternatively, paste each file in `supabase/migrations/` (in order) into the SQL editor.
3. **Authentication → URL Configuration:** set **Site URL** to your app URL and add `http://localhost:3000/auth/confirm` and `https://<your-domain>/auth/confirm` to **Redirect URLs**.
4. **Authentication → Sign In / Providers → Email:** keep **Confirm email** on (recommended).
5. *(Recommended)* In **Authentication → Email Templates**, make links work across devices by pointing them at the token-hash flow:
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

   The default templates also work (PKCE code flow), but only when the link is opened in the same browser that started the flow.
6. *(Recommended)* **Database → Extensions:** enable `pg_cron`, then re-run the `do $$ … cron.schedule …` block at the end of the core migration, or run:
   ```sql
   select cron.schedule('askly-purge-abuse-metadata', '17 3 * * *', 'select public.purge_expired_abuse_metadata()');
   ```
7. Confirm **Database → Publications → supabase_realtime** includes `messages` and `notifications` (the migration adds them).

### 2b. Local Supabase (Docker)

```bash
npm run db:start        # starts Supabase locally and applies migrations
npx supabase status     # prints the local URL and keys for .env.local
```

The local stack is configured in `supabase/config.jsonc`. For it to match production, set `auth.email.enable_confirmations` to `true` and add `http://localhost:3000/auth/confirm` to `auth.additional_redirect_urls`. Local emails appear in Mailpit (URL shown by `supabase status`).

### 3. Run

```bash
npm run dev
```

Open http://localhost:3000, sign up, then visit `/u/<your-username>` in a private window to send yourself a message.

### Moderators

Moderators are added manually:

```sql
insert into public.moderators (user_id)
select id from public.profiles where username = 'your_username';
```

They get a **Moderation** tab listing open reports.

### CAPTCHA (optional)

Create a Cloudflare Turnstile widget and set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Anonymous sends then require a valid token. You can also enable Turnstile for sign-up in **Authentication → Attack Protection**.

### Push notifications (optional)

Generate a VAPID key pair with `npx web-push generate-vapid-keys` and set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (secret) and `VAPID_SUBJECT` (your site's https URL or a `mailto:` address). Without them the app works and the notifications switch shows as unavailable.

How it works: `public/sw.js` is the service worker; `src/lib/push/client.ts` subscribes the browser and posts the subscription to `/api/push`, which stores it in `push_subscriptions` (server-only, no client access). After a message is accepted, `sendMessage` schedules `sendPushToUser` with `after()`, so the sender's response time is unchanged and blocked senders trigger nothing. Subscriptions that push services report as gone (404/410) are deleted. Signing out removes the current device's subscription. Locally, push works on `http://localhost`; on iPhone it needs HTTPS and the app added to the home screen.

### Email templates

Templates live in `supabase/templates/` and are generated from one layout in `scripts/email/build.mjs` (email-safe tables and inline CSS, dark mode, an Outlook-compatible button, token-hash links that work across devices).

```bash
npm run email:build             # regenerate supabase/templates/*.html after editing the script
npm run email:push -- --dry-run # show which template fields would change on the hosted project
npm run email:push              # update only the templates and subjects on the hosted project
```

The local stack picks them up from `supabase/config.jsonc`. **Hosted free-tier projects need a custom SMTP provider before Supabase accepts custom templates** (Authentication → Emails → SMTP Settings; Resend, Brevo, Postmark and SendGrid all work). Supabase's built-in sender is rate limited and meant for testing anyway.

### Regenerating database types

`src/lib/supabase/database.types.ts` was written by hand to match the migrations. After connecting a database, regenerate it:

```bash
npm run db:types          # local
npm run db:types:remote   # linked project
```

---

## Testing

```bash
npm test                  # everything below except pgTAP
npm run test:db           # RLS + database rules on in-process Postgres (no Docker needed)
npm run test:db:supabase  # pgTAP smoke tests against a running local Supabase
npm run check             # typecheck + lint + tests + production build
```

- `tests/db` runs the real migrations on PGlite, with Supabase's roles, default grants, `auth.uid()` and storage recreated. It checks: inbox isolation, anonymous visitors having no inbox access, no direct inserts, column-level restrictions, reply and report permissions, moderator-only review, hidden abuse metadata and block identifiers, retention purge, rate-limit function, privacy preferences, duplicate detection, silent block drops, account-deletion cascades and storage folder policies.
- `tests/api` covers the route handlers: anonymous vs identified submission, server-side recipient and sender resolution, honeypot, spam, CAPTCHA, rate limiting, error masking, authentication on every private endpoint, and 404s for other users' messages.

---

## Deploying to Vercel

1. Push the repository to GitHub/GitLab and import it in Vercel (framework preset: Next.js).
2. In **Settings → Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `NEXT_PUBLIC_SITE_URL` (your production URL), plus the optional variables if used (Turnstile, the three VAPID push variables). Mark `SUPABASE_SECRET_KEY` and `VAPID_PRIVATE_KEY` as **Sensitive**.
3. Apply migrations to the production database (`npm run db:push` against the linked project) **before** the first deploy.
4. Add `https://<your-domain>/auth/confirm` to Supabase's Redirect URLs and set the Site URL.
5. Deploy. Verify by signing up, confirming your email, sending a message from a private window, and watching it appear live in the inbox.

The build doesn't need Supabase credentials. Pages that need data show a clear error until the variables are set.

---

## Known limitations and next steps

- Anonymous blocking is IP-based and best-effort (see Security model).
- Rate limiting uses fixed windows in Postgres. At high scale, consider Redis/Upstash.
- Moderation is a basic queue. There's no automated content classification yet.
- Push notifications are best-effort (`after()` isn't retried). There are no email notifications for new messages.
