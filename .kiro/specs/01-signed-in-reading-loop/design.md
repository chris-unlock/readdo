# Signed-In Reading Loop — Technical Design

**Spec:** 01-signed-in-reading-loop  
**Status:** Approved — updated after owner review (2026-12-01)

---

## Guiding constraint

Smallest stack that proves the cross-device journey (REQ-CROSS-1) with correct ownership checks (REQ-SUB-5, REQ-AUTH-3) and safe feed fetching (REQ-SUB-4, REQ-NF-3) on a publicly reachable URL before the December 4, 2026 deadline.

---

## Stack choices

### Framework: Next.js (App Router)

Single repo for UI and API route handlers. App Router server components keep data fetching server-side by default. Deploys on Vercel with zero config.

### Auth: Supabase Auth + Resend (magic link / OTP)

Supabase Auth handles sessions, user records, and RLS identity (`auth.uid()`). Resend delivers the magic link and OTP emails. Users create their own accounts and sign back in from any device with just their email — no OAuth provider required, no developer present needed for a judge.

The Supabase JS client (`@supabase/ssr`) manages session cookies in Next.js via server-side helpers. The `user.id` from `supabase.auth.getUser()` is the ownership key on all tables; it is never read from the request body.

**Why not Clerk:** owner has extensive Supabase Auth + Resend experience; single-vendor for auth and DB simplifies the stack and removes a Clerk JWT → Supabase RLS bridging step.

**Resend configuration:** one transactional email domain, one API key. Supabase's SMTP settings point to Resend's SMTP endpoint. Magic link and OTP templates live in the Supabase dashboard. No custom email server to maintain.

### Database: Supabase (Postgres)

Same project as auth. RLS policies use `auth.uid()` natively — no JWT claim bridging needed. Schema migrations via SQL files in `supabase/migrations/`. TypeScript types generated from the schema via `supabase gen types`.

### Feed parsing: `fast-xml-parser` + `@mozilla/readability` + `sanitize-html`

Server-side only. `fast-xml-parser` parses RSS 2.0 and Atom 1.0. Raw feed HTML is stored as-is in JSONB. At ingest time, `@mozilla/readability` extracts a clean, reader-mode version of the content (same library as Firefox Reader Mode). `sanitize-html` sanitizes the Readability output before it is stored and again before it is rendered, as a defense-in-depth measure.

The reading view renders `content_readable` by default. If Readability returns nothing useful (short feeds, link-only entries), the view falls back to sanitized raw feed HTML. The original link is always present.

### Deployment: Vercel

Free hobby tier is sufficient for the hackathon judge. Custom domain (`readdo.app`) can be pointed later.

---

## Data model

```sql
-- auth.users is owned by Supabase Auth; user_id = auth.uid() (uuid)

CREATE TABLE subscriptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feed_url    text NOT NULL,
  title       text NOT NULL,
  site_url    text,                    -- feed's declared homepage link
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, feed_url)
);

CREATE TABLE feed_entries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL,       -- denormalized for RLS simplicity
  entry_key       text NOT NULL,       -- stable dedup key (guid/id/link)
  title           text NOT NULL,
  link            text NOT NULL,
  author          text,
  published_at    timestamptz NOT NULL,
  raw_content     jsonb,               -- full feed entry as parsed (HTML, metadata)
  content_readable text,              -- Readability-extracted clean HTML (sanitized)
  UNIQUE (subscription_id, entry_key)
);

CREATE TABLE read_states (
  user_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id  uuid NOT NULL REFERENCES feed_entries(id) ON DELETE CASCADE,
  read_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);
```

**Notes:**
- `raw_content` JSONB holds the full parsed entry object (title, links, description, content:encoded, etc.). This preserves fidelity for future use without re-fetching.
- `content_readable` is the Readability-extracted, `sanitize-html`-cleaned HTML string stored at ingest. Rendered directly in the reading view inside a sandboxed container.
- `read_states` uses a composite PK — no surrogate ID needed; presence = read, absence = unread.
- `user_id` on `feed_entries` is denormalized so RLS policies don't require a join to `subscriptions` on every row check.

---

## RLS policies

```sql
-- subscriptions
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON subscriptions
  USING (user_id = auth.uid());

-- feed_entries
ALTER TABLE feed_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON feed_entries
  USING (user_id = auth.uid());

-- read_states
ALTER TABLE read_states ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner access" ON read_states
  USING (user_id = auth.uid());
```

The app-layer also filters by `user_id` from `supabase.auth.getUser()` on every query. RLS is a second enforcement layer, not the only one.

---

## API surface (Next.js Route Handlers)

All handlers call `supabase.auth.getUser()` at the top. Any unauthenticated request (no valid session cookie) returns 401. `user.id` from that call is used for all queries; it is never taken from the request body or URL params.

| Method | Path | Action |
|---|---|---|
| GET | `/api/subscriptions` | List user's subscriptions with unread counts |
| POST | `/api/subscriptions` | Subscribe to a feed URL |
| DELETE | `/api/subscriptions/[id]` | Unsubscribe (verify ownership before delete) |
| GET | `/api/entries` | Unread entries, all subscriptions, `published_at ASC` |
| GET | `/api/entries?subscriptionId=` | Entries for one subscription |
| POST | `/api/entries/[id]/read` | Mark entry read |
| DELETE | `/api/entries/[id]/read` | Mark entry unread |

Feed fetching is synchronous inside POST `/api/subscriptions`: fetch → parse → Readability → sanitize → store up to 10 entries → return. A background job replaces this in a later spec.

---

## Feed fetch and ingest pipeline

Implemented in `lib/feed/ingest.ts`, called server-side only:

1. Parse and validate URL — reject non-HTTP(S) schemes.
2. DNS resolve — reject RFC 1918 (`10.x`, `172.16–31.x`, `192.168.x`), loopback (`127.x`, `::1`), link-local (`169.254.x`, `fe80::`). Check applies after every redirect.
3. `fetch()` with a 10-second `AbortController` timeout. Stream and abort if the response body exceeds 5 MB.
4. Parse with `fast-xml-parser` (external entities disabled, `processEntities: false`).
5. Map to normalized `ParsedEntry[]` — RSS and Atom both handled.
6. For each entry: run `@mozilla/readability` on the feed-supplied HTML content to produce `content_readable`. Run `sanitize-html` on the result (allowlist: standard inline and block elements, no `<script>`, no event handlers, no `javascript:` hrefs). Store original in `raw_content` JSONB.
7. Sort by `published_at DESC`, take 10, insert with `ON CONFLICT DO NOTHING` on `(subscription_id, entry_key)`.

This covers REQ-SUB-4, REQ-ERR-2, and REQ-NF-3.

---

## Reading view rendering

The entry detail page renders `content_readable` as inner HTML inside a scoped prose container (Tailwind `prose` class or equivalent). `sanitize-html` runs server-side at ingest; no client-side `innerHTML` with unsanitized content. If `content_readable` is empty or very short (< 100 chars), the view shows a "Read the full article" link to the original instead of a blank body.

No `<iframe>`, no external script loading, no third-party embeds from feed content.

---

## UI structure

```
app/
  (auth)/
    login/page.tsx           — email input → Supabase magic link / OTP
    auth/callback/route.ts   — Supabase Auth callback handler (exchanges code for session)
  (app)/
    layout.tsx               — requires session; sidebar nav + main area
    page.tsx                 — unified unread queue or CaughtUp state
    subscriptions/
      page.tsx               — subscription list + AddFeedForm
    subscriptions/[id]/
      page.tsx               — single-source entry list
    entries/[id]/
      page.tsx               — entry detail: readable content, MarkReadButton, original link
components/
  AddFeedForm.tsx            — email input, POST /api/subscriptions, inline error/success
  EntryList.tsx              — list of EntryCard, accepts entries + subscription context
  EntryCard.tsx              — title, source name, date, author, excerpt preview
  EntryDetail.tsx            — renders content_readable prose, original link
  CaughtUp.tsx               — "You're all caught up." — no content appended
  MarkReadButton.tsx         — POST/DELETE /api/entries/[id]/read, optimistic update
```

Client components (`"use client"`) are limited to interactive controls. Data fetching stays in server components.

---

## Auth flow

1. User enters email on `/login`. App calls `supabase.auth.signInWithOtp({ email })`. Supabase sends a magic link / OTP via Resend.
2. User clicks the link or enters the code. The `auth/callback` route handler exchanges the token for a session cookie via `@supabase/ssr`.
3. All subsequent requests include the session cookie. Server components and route handlers call `supabase.auth.getUser()` to verify it.
4. `middleware.ts` redirects unauthenticated requests to `/login` for the `(app)` route group.

---

## Chronological ordering

SQL: `ORDER BY published_at ASC, entry_key ASC`. Ties broken by `entry_key` lexicographically — deterministic and stable. Where a feed has no date fields, `published_at` is set to `now()` at ingest time (a known limitation for dateless feeds, not a product defect).

---

## Ownership enforcement

Two layers, both always applied:
1. **App layer:** every query passes `user_id` from `supabase.auth.getUser()`. Supabase client uses the user's session JWT for RLS.
2. **Database layer:** RLS policies on all three tables enforce `user_id = auth.uid()`.

Acceptance scenario A6 (direct API request with second account's session cannot touch first account's data) is verified by an integration test.

---

## What is explicitly not in this design

- Background feed polling / cron (subscribe-time fetch only for checkpoint 1)
- Website URL → feed discovery
- OPML import/export
- Private notes
- Full-text fetch from the original article URL
- Social features

---

## Open questions resolved

| Question | Decision |
|---|---|
| Auth provider | Supabase Auth + Resend (magic link / OTP) |
| Database | Supabase Postgres (same project) |
| Hosting | Vercel |
| Framework | Next.js App Router |
| Feed content storage | Full entry in `raw_content` JSONB + Readability-extracted `content_readable` |
| Reading view | Renders `content_readable`; falls back to original link if empty |
| Feed entry batch on subscribe | 10 most recent |
| Ordering | `published_at ASC`, tie-break `entry_key ASC` |
| Mark read on open | No — explicit action only (PRD §4) |
| HTML sanitization | `sanitize-html` at ingest (server-side); allowlist only |
