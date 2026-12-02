# Signed-In Reading Loop — Tasks

**Spec:** 01-signed-in-reading-loop  
**Status:** Ready to execute  
**Updated:** 2026-12-01 — stack revised to Supabase Auth + Resend, full content in JSONB, Readability extraction

Tasks are ordered: each leaves a runnable or verifiable state. Complete them in sequence. Do not start T2 until T1's acceptance check passes.

---

## T1 · Project scaffold and auth

**Goal:** Repo exists, app boots locally, magic link / OTP sign-in works, and a protected page rejects unauthenticated requests.

**Steps:**

1. Check safe Next.js version: `npm view next time --json` — pick newest version ≥ 7 days old.
   Run: `npx create-next-app@<safe-version> readdo --typescript --tailwind --eslint --app --src-dir=false`
2. Check safe package versions (all ≥ 7 days old) for:
   - `@supabase/supabase-js`
   - `@supabase/ssr`
   Install both.
3. Create a Supabase project. In the Supabase dashboard:
   - Enable email provider (magic link + OTP).
   - Under Auth → SMTP, configure Resend's SMTP endpoint (`smtp.resend.com:465`) with the Resend API key as the SMTP password, sender address `noreply@readdo.app` (or a verified Resend domain).
   - Set the site URL and redirect URL to `http://localhost:3000` for local dev.
4. Add `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   ```
   Add `.env.example` with the same keys as empty placeholders. Add `.env*.local` to `.gitignore`.
5. Create `lib/supabase/server.ts` — server-side Supabase client using `@supabase/ssr` `createServerClient` (reads/writes cookies from Next.js request context).
6. Create `lib/supabase/client.ts` — browser-side Supabase client using `@supabase/ssr` `createBrowserClient` (for client components that need the session).
7. Create `middleware.ts` — calls `supabase.auth.getUser()`; redirects unauthenticated requests for `/(app)/*` to `/login`.
8. Create `app/(auth)/login/page.tsx` — email input form. On submit, calls `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: '/auth/callback' } })`. Shows "Check your email" after submission.
9. Create `app/auth/callback/route.ts` — exchanges the `code` query param for a session via `supabase.auth.exchangeCodeForSession(code)`, then redirects to `/`.
10. Create `app/(app)/layout.tsx` — reads session server-side; redirects to `/login` if none. Renders a nav with a sign-out button.
11. Create a minimal `app/(app)/page.tsx` showing the authenticated user's email.

**Acceptance:**
- `npm run dev` loads the app.
- Visiting `/` unauthenticated redirects to `/login`.
- Submitting a valid email sends a magic link/OTP via Resend.
- Clicking the link (or entering the OTP) completes sign-in and lands at `/` showing the user's email.
- Opening `/` in a new tab without signing in again shows the same user (session cookie persists).
- Sign-out clears the session and redirects to `/login`.

**Regression check:** `tests/auth.test.ts` — assert that a GET to a protected route handler with no session cookie returns 401.

---

## T2 · Database schema and query helpers

**Goal:** Schema migrated, RLS active, typed query helpers cover all data access.

**Steps:**

1. Install Supabase CLI (check version age). Initialize: `supabase init` in the project root.
2. Write `supabase/migrations/0001_initial.sql` with the schema from `design.md`:
   - `subscriptions` table
   - `feed_entries` table (with `raw_content jsonb` and `content_readable text`)
   - `read_states` table (composite PK)
   - RLS policies on all three tables (`user_id = auth.uid()`)
3. Apply migration: `supabase db push` (against the hosted Supabase project) or via the Supabase dashboard SQL editor.
4. Generate TypeScript types: `supabase gen types typescript --project-id <id> > lib/supabase/types.ts`.
5. Create `lib/db.ts` with typed query helpers using the server-side Supabase client. Each helper accepts a `supabase` client instance (already scoped to the authenticated user's session via `@supabase/ssr`) — no manual `user_id` parameter needed since RLS enforces it:
   - `getSubscriptions(supabase)` — returns subscriptions with unread counts via a subquery
   - `createSubscription(supabase, { feedUrl, title, siteUrl })` — inserts and returns the new row
   - `deleteSubscription(supabase, id)` — deletes; RLS prevents deleting another user's row
   - `getEntries(supabase, { subscriptionId?, unreadOnly? })` — returns entries with `is_read` boolean, ordered `published_at ASC, entry_key ASC`
   - `getEntry(supabase, id)` — single entry with `is_read`
   - `upsertReadState(supabase, entryId)` — inserts into `read_states`
   - `deleteReadState(supabase, entryId)` — deletes from `read_states`

**Acceptance:**
- `getSubscriptions` with a valid session returns `[]` for a fresh user (no error).
- Seed one subscription for user A. `getSubscriptions` with user B's session returns `[]` (RLS enforced).

**Regression check:** `tests/ownership.test.ts` — seed subscription for user A, assert user B's query via the DB helper returns empty. Use Supabase's service role client to seed, then switch to user B's anon client to query.

---

## T3 · Feed ingest pipeline

**Goal:** `ingestFeed(url)` safely fetches, parses, extracts readable content, and returns normalized `IngestedEntry[]` ready for storage.

**Steps:**

1. Check safe versions for:
   - `fast-xml-parser`
   - `@mozilla/readability`
   - `jsdom` (Readability requires a DOM — use `jsdom` server-side)
   - `sanitize-html`
   Install all.
2. Create `lib/feed/fetch.ts`:
   - Validate URL — reject non-HTTP(S) schemes.
   - `dns.resolve4` / `dns.resolve6` the hostname; reject RFC 1918, loopback, link-local addresses. Re-check after each redirect.
   - `fetch()` with a 10-second `AbortController` timeout.
   - Stream the response; abort and throw if cumulative bytes exceed 5 MB.
   - Return the raw XML string.
3. Create `lib/feed/parse.ts`:
   - Parse with `fast-xml-parser` (`processEntities: false`, `ignoreAttributes: false`).
   - Support RSS 2.0 (`<channel>/<item>`) and Atom 1.0 (`<feed>/<entry>`).
   - Normalize to `ParsedEntry[]`: `{ entryKey, title, link, author, publishedAt, rawHtml }`.
   - `entryKey`: prefer `<guid>`/`<id>`, fall back to `link`.
   - `publishedAt`: prefer `<pubDate>`/`<published>`, fall back to `<updated>`, fall back to `new Date()`.
   - `rawHtml`: prefer `<content:encoded>`, fall back to `<content>`, fall back to `<description>/<summary>`.
4. Create `lib/feed/extract.ts`:
   - For each entry: build a minimal HTML document from `rawHtml`, run `@mozilla/readability` via `jsdom`.
   - If Readability returns a result with `content.length > 100`, use it.
   - Run `sanitize-html` on the result with an allowlist: block elements (`p`, `h1`–`h6`, `ul`, `ol`, `li`, `blockquote`, `pre`, `figure`, `figcaption`), inline elements (`a`, `strong`, `em`, `code`, `s`, `mark`), `img` (src must be absolute HTTP(S), no data URIs). Strip `style`, `class`, event handlers, `javascript:` hrefs.
   - If Readability returns nothing useful, run `sanitize-html` on `rawHtml` directly with the same allowlist.
   - Return `{ contentReadable: string | null }`.
5. Create `lib/feed/ingest.ts` — compose fetch → parse → extract. Sort by `publishedAt DESC`, take 10, return `IngestedEntry[]` (the `ParsedEntry` fields plus `contentReadable` and `rawContent` JSONB).
6. Create `lib/feed/feedMeta.ts` — extract feed title and site URL (`<channel>/<link>` or `<feed>/<link rel="alternate">`) for the subscription record.

**Acceptance (unit tests, mocked HTTP via `msw` — no real network calls in CI):**
- Valid RSS 2.0 → returns normalized entries.
- Valid Atom 1.0 → returns normalized entries.
- Entry with `<content:encoded>` → `contentReadable` is non-empty, contains no `<script>`.
- Entry with no date fields → `publishedAt` is a valid non-null `Date`.
- Entry with no guid → `entryKey` falls back to the link URL.
- Private IP URL (`http://192.168.1.1/feed`) → throws `FetchBlockedError`.
- `http://` scheme URL → throws validation error (before DNS lookup).
- Response body > 5 MB → throws size-limit error.
- Readability returns nothing → `contentReadable` is `null` (falls back to sanitized rawHtml or null).
- Feed HTML with `<script>alert(1)</script>` in content → `contentReadable` contains no `<script>`.

---

## T4 · Subscribe and entries API routes

**Goal:** REST API covers all reading loop actions. Ownership enforced. Feed errors return useful messages.

**Steps:**

1. `app/api/subscriptions/route.ts`:
   - **GET:** call `getSubscriptions(supabase)`, return JSON.
   - **POST:** validate body has `url` (string). Call `ingestFeed(url)` — catch errors and return 400 with a human-readable `error` field. On success, call `createSubscription` then bulk-insert entries via `supabase.from('feed_entries').upsert(..., { onConflict: 'subscription_id,entry_key' })`. Return 201 with subscription + entry count.
2. `app/api/subscriptions/[id]/route.ts`:
   - **DELETE:** call `deleteSubscription(supabase, id)`. RLS handles ownership; if the row doesn't exist (or belongs to another user), Supabase returns 0 rows — respond 404.
3. `app/api/entries/route.ts`:
   - **GET:** accept optional `?subscriptionId=` query param. Call `getEntries(supabase, { subscriptionId, unreadOnly: true })` by default. Return JSON array.
4. `app/api/entries/[id]/read/route.ts`:
   - **POST:** call `upsertReadState(supabase, id)`. Entry ownership verified implicitly by RLS on `feed_entries` join. Return 200.
   - **DELETE:** call `deleteReadState(supabase, id)`. Return 200.

**Acceptance:**
- POST valid public feed URL → 201, entries in DB.
- POST private IP URL → 400 with error string, no subscription created.
- POST malformed feed → 400 with error string.
- GET `/api/entries` returns entries sorted `published_at ASC`.
- DELETE subscription → 200; subsequent GET `/api/entries` excludes those entries.
- DELETE `/api/subscriptions/[other-user-id]` with wrong session → 404 (not 403 — no information leak about existence).
- POST `/api/entries/[other-user-entry-id]/read` with wrong session → RLS violation → 400/404 from Supabase, surfaced as 403 from the route.

**Regression check:** extend `tests/ownership.test.ts` with API-level assertions for entries and read state.

---

## T5 · Reading UI

**Goal:** A judge can add a feed, see the entry list, open and read an entry, mark entries read, and reach "You're all caught up."

**Steps:**

1. **`app/(app)/page.tsx`** — unified unread queue. Server component: fetch entries via `getEntries(supabase, { unreadOnly: true })`. Render `<EntryList>` or `<CaughtUp>` when empty. Show total unread count in the page heading.

2. **`components/EntryCard.tsx`** — displays: title (link to `/entries/[id]`), source name (link to `/subscriptions/[id]`), publication date (formatted), author if present, a short preview (first 160 chars of plain text stripped from `content_readable`, or "No preview available"). No mark-read on render.

3. **`components/EntryList.tsx`** — renders a list of `<EntryCard>`. Accepts `entries` prop. No infinite scroll; show all loaded entries.

4. **`app/(app)/entries/[id]/page.tsx`** — entry detail. Server component: `getEntry(supabase, id)` — redirect to 404 if not found (RLS handles ownership silently). Render: title, source name + link, date, author, `<EntryDetail content={entry.content_readable} />`, prominent "View original" link. `<MarkReadButton>` below the content.

5. **`components/EntryDetail.tsx`** — renders `content_readable` as `dangerouslySetInnerHTML` inside a `<div className="prose ...">` container. If `content_readable` is null or < 100 chars, renders a "Read the full article at [source]" link instead. Sanitization was done at ingest; this is display-only.

6. **`components/MarkReadButton.tsx`** — client component. Accepts `entryId` and `isRead`. POST to `/api/entries/[id]/read` or DELETE to unread. Uses `useTransition` + `router.refresh()` for optimistic feel. Shows "Mark read" / "Mark unread" toggle.

7. **`components/CaughtUp.tsx`** — renders "You're all caught up." centered, with a quiet secondary note ("New posts will appear when your sources publish."). No suggestions, no content.

8. **`app/(app)/subscriptions/page.tsx`** — list of subscriptions with unread counts, each linking to `/subscriptions/[id]`. `<AddFeedForm>` at the top.

9. **`components/AddFeedForm.tsx`** — client component. Controlled URL input. POST to `/api/subscriptions`. On success: show source title + entry count, clear input. On error: show the API's `error` string inline in red. No page reload.

10. **`app/(app)/subscriptions/[id]/page.tsx`** — single-source entry list. Same `<EntryList>` with `?subscriptionId=` passed to the entries fetch. Show source title and unsubscribe button.

11. **Nav** (in `app/(app)/layout.tsx`): "Readdo" home link → `/`, "Subscriptions" → `/subscriptions`, sign-out button (calls `supabase.auth.signOut()` + redirect to `/login`).

**Acceptance (manual pass on `localhost:3000`):**
- Add a known public feed URL (e.g. a test Atom feed or `https://hnrss.org/frontpage`) → source appears in subscription list, entries appear on the queue page, ordered oldest first.
- Open an entry → readable content visible (or "View original" if feed is link-only). Entry not yet marked read.
- Click "Mark read" → entry disappears from the unread queue. Navigating back shows the queue without it.
- Mark all entries read → "You're all caught up." shown. No other content appears.
- Reload the page → caught-up state persists.
- Add a bad URL (`http://192.168.1.1/feed`) → inline error message; existing subscriptions unaffected.
- Unsubscribe → source removed from list; entries no longer appear.
- Mobile viewport (375px wide): all core actions (add feed, read entry, mark read) are reachable without horizontal scroll.
- Keyboard: tab through feed form and mark-read button, activate with Enter/Space.

---

## T6 · Deploy, cross-device verification, and judge walkthrough

**Goal:** The PRD §9 first hosted checkpoint passes end-to-end on the public URL.

**Steps:**

1. Push repo to GitHub (public repository — required for submission).
2. Deploy to Vercel. Set environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
3. In Supabase Auth settings: add the Vercel production URL to allowed redirect URLs.
4. In Resend: verify the sending domain; confirm transactional email is not rate-limited for the demo volume.
5. Walk the full judge scenario in a **fresh browser** (no cookies, incognito):
   - Open the hosted URL → redirected to login.
   - Enter email → magic link / OTP arrives via Resend.
   - Sign in → land on the queue page (empty, fresh account).
   - Add two public feed URLs → entries appear for both, blended chronologically.
   - Open an entry → title, source name, date, readable content (or original link), "Mark read" button all present.
   - Mark entries read until the queue is empty → "You're all caught up." displayed.
   - Open the same account in a **second browser** (or incognito window) → same subscriptions, same read state.
6. Run the feed failure scenario: add `http://thisdoesnotexist.invalid/feed` → error message, existing subscriptions intact.
7. Verify ownership via API (curl or test): send a request to `/api/entries/[entry-id-from-account-A]` with account B's session cookie → receives 403 or 404.
8. Write judge credential instructions for the Devpost private field.

**Acceptance (all must pass on the hosted URL):**

| Scenario | Pass condition |
|---|---|
| A1 First read | Subscribe, see entries, open one, mark read, reload — state persists |
| A2 Chronological | Entries from two sources blended oldest-first, no promoted content |
| A3 Completion | Last mark-read shows "You're all caught up." — nothing appended |
| A4 Feed failure | Bad URL → user-readable error; other subscriptions unaffected |
| A5 Cross-device | Second browser shows same subscriptions and read state |
| A6 Ownership | Second account's session cannot read or mutate first account's data |

**All regression checks run:** auth 401 test, DB ownership test, feed ingest unit tests.

---

## Task ordering

```
T1 → T2 → T3 → T4 → T5 → T6
```

T3 unit tests must pass before T4 uses `ingestFeed`. T4 API must respond correctly before T5 wires it into the UI.

---

## What comes next (spec 02)

Once T6 passes:
- Private Markdown notes on entries (PRD §9 "first addition to that loop")
- Notes private by default, ownership-checked
- Note persists across devices
- Read entries accessible from a finished queue
- Verification: second account cannot read first account's note

Create `.kiro/specs/02-private-notes/requirements.md` after T6.
