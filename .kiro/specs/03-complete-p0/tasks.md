# Spec 03 — Tasks

Work runs as parallel tracks, each owned by one agent with a fixed set of files. The orchestrator owns shared files and integration. Requirements: [requirements.md](./requirements.md). Design notes are inline per task.

## T0 Foundation (orchestrator) — done

- Migration `0005_refresh_state.sql`: `subscriptions.last_fetched_at`, `last_error`, `last_error_at`. Applied locally, types regenerated. Production push is in T8.
- `lib/feed/subscribe.ts`: `subscribeToFeed(supabase, userId, inputUrl, { discover })` fetches and parses before writing, returns 409 on a duplicate `feed_url` (Postgres 23505). Used by `POST /api/subscriptions` and OPML import.
- `lib/feed/ingest.ts`: `prepareFeed(xml)` (parse once, bind ids later) and `ingestFeed(feedUrl, …)` for refresh.
- `lib/feed/discover.ts`: `resolveFeed(inputUrl, { discover })` seam, a pass-through until T2.

## Track rules

- Edit only the files your task owns. Shared pages are wired by the orchestrator.
- No new dependencies, no commits, no `next build`, no `supabase db reset`, no `.env*` reads. Run your own tests by file (`npx vitest run tests/<file>`). Other tracks are editing in parallel, so ignore type or test errors outside your files.
- Database tests run against the local Docker stack only, following `tests/db-ownership.test.ts`.

## T1 Refresh and failed sources — REQ-REF-1..5

Owns: `lib/feed/refresh.ts`, `app/api/refresh/route.ts` (POST, all sources), `app/api/subscriptions/[id]/refresh/route.ts` (POST, one source), `components/RefreshButton.tsx`, `components/FailingSourcesNotice.tsx`, `components/CaughtUp.tsx`, `components/SubscriptionList.tsx`, `app/(app)/subscriptions/page.tsx`, tests `tests/refresh*.test.ts`.

- `refreshSubscription` calls `ingestFeed` then `insertEntries` (upsert, ignore duplicates). Success sets `last_fetched_at`, clears `last_error*`, updates title/site URL only if the feed supplies them. Failure writes `last_error` (short, reader-facing) and `last_error_at`, never deletes entries.
- Refresh-all: the caller's subscriptions not refreshed in the last 2 minutes, concurrency 4, stop starting new fetches after ~40 s; `maxDuration = 60`. Returns `{ newEntries, refreshed, failed, skipped }`. New-entry count: compare entry count before and after, or the upsert's returned rows.
- One-source refresh ignores the 2-minute skip; 404 for a subscription that is not yours.
- `RefreshButton` (client): `scope: 'all' | { subscriptionId }`, shows result in `role="status"`, then `router.refresh()`.
- `FailingSourcesNotice` (server component, props: failing subscriptions): one quiet line linking to `/subscriptions`.
- Done when: refreshing an unchanged feed keeps read state and notes (local DB test); a failing fetch records the error and keeps entries; another user's subscription id returns 404.

## T2 Website discovery — REQ-DISC-1..4

Owns: `lib/feed/discover.ts`, `lib/feed/fetch.ts`, `components/AddFeedForm.tsx`, tests `tests/discover.test.ts` (and additions to `tests/fetch.test.ts`).

- Add a fetch that returns body, content type and final URL under the existing policy (per-hop validation, size and time limits). Keep `fetchFeedXml` behaviour and its tests intact.
- `resolveFeed`: normalise bare domains; fetch; if it parses as a feed use it; if HTML, read `<link rel="alternate" type="application/rss+xml|atom+xml|feed+json?">` (RSS/Atom only) with jsdom (already a dependency, no scripts), resolve relative to the final URL, try up to 3 candidates; else try `/feed`, `/rss`, `/feed.xml`, `/rss.xml`, `/atom.xml`, `/index.xml` on the same origin. Bound total discovery time.
- Form: field `type="text"` with `inputMode="url"`, visible label, hint "Feed or website URL".
- Done when: tests show a page linking to a private-address feed is refused, relative links resolve, bare domains work, a non-feed page gives the REQ-DISC-4 message.

## T3 OPML import and export — REQ-OPML-1..5

Owns: `lib/opml.ts`, `app/api/opml/route.ts` (GET export, POST import), `components/OpmlPanel.tsx`, tests `tests/opml*.test.ts`.

- Parse with `fast-xml-parser` (already a dependency) with entity processing off; reject input containing `<!DOCTYPE` or `<!ENTITY`. Flatten nested outlines; accept `xmlUrl` (case-insensitive attribute) with http/https only; de-duplicate within the file.
- Import: body is the file (`multipart/form-data` field `file`, or raw `text/xml`), 1 MB limit. Skip URLs already in the library without fetching. Call `subscribeToFeed(..., { discover: false })` for up to `OPML_IMPORT_LIMIT = 50`, concurrency 4, stop starting new feeds after ~40 s, `maxDuration = 60`. Return one result per outline.
- Export: `Content-Disposition: attachment; filename="readdo-subscriptions.opml"`, OPML 2.0, XML-escaped attributes.
- `OpmlPanel` (client): file input with label, Import button, results list in `role="status"`, Export link. Calls `router.refresh()` after import.
- Done when: tests cover DOCTYPE/entity rejection, `javascript:`/`file:`/private-host URLs skipped or refused, repeat import reports all "already subscribed" and fetches nothing, export escapes `&<>"`, signed-out requests get 401.

## T4 Queue controls — REQ-Q-1..3

Owns: `lib/db.ts`, `app/api/entries/route.ts`, `app/api/entries/read-all/route.ts`, `components/MarkAllReadButton.tsx`, `components/SortToggle.tsx`, `app/(app)/page.tsx`, `app/(app)/subscriptions/[id]/page.tsx`, `lib/sort.ts`, tests `tests/read-all*.test.ts`.

- Sort: cookie `readdo_sort` = `newest` | `oldest`, default `newest`. `getEntries` takes `order`; order by `published_at` then `id`, both reversed together.
- `POST /api/entries/read-all` body `{ entryIds: string[] }` (max 500) or `{ subscriptionId }`. Select the caller's own entries matching the request, then insert read states for those only. Returns `{ marked }`.
- `MarkAllReadButton` confirms with the count. Source page gets an Unread / All filter only if it fits cleanly; not required.
- Leave a clearly marked spot in the queue header and source page header where the orchestrator adds `RefreshButton` and `FailingSourcesNotice`.
- Done when: a local DB test shows user B cannot mark user A's entries via either body shape; sort persists via cookie.

## T5 Installable app and proxy — REQ-PWA-1..2

Owns: `app/manifest.ts`, `app/icon.*`, `app/apple-icon.*`, `public/` icon files, `app/layout.tsx`, `middleware.ts` → `proxy.ts`, tests `tests/proxy.test.ts`.

- Read `node_modules/next/dist/docs/` for the manifest, icon and proxy conventions in this Next version before writing code.
- Icons are original (generated in code, e.g. `ImageResponse`, or simple SVG-derived PNGs). No third-party marks.
- Proxy matcher lets `/manifest.webmanifest`, icon routes and static assets through without a session.
- Done when: test shows signed-out requests to the manifest and icons pass and an app page redirects to `/login`.

## T6 Submission drafts (parallel, docs only)

Owns: `README.md`, `docs/submission/devpost-draft.md`.

- README: what Readdo is, the live URL, feature list limited to what is implemented (spec 03 items marked pending until T8), local setup (Docker Supabase, `npm run db:*`), tests, security notes (fetch policy, RLS, safe Markdown), how Kiro was used (specs, steering, the migration gate), licence.
- Devpost draft per PRD §11. Describe only implemented features.

## T7 Integration (orchestrator)

Wire `RefreshButton`, `FailingSourcesNotice` and `OpmlPanel` into pages; full `tsc`, `eslint`, `npm test`, local DB tests, `next build`; review diffs for scope and safety; commit per track.

## T8 Ship and walk through (owner + orchestrator)

`supabase db push --dry-run` (owner reads it), `supabase db push`, deploy, then the hosted walkthrough in a fresh browser:

- **P1** Add a website URL (not the feed URL); the feed is found. Add its feed URL; told already subscribed.
- **P2** Refresh all; new entries (if any) appear, read entries stay read, notes stay.
- **P3** Add a feed, then make it fail (or use a known-dead feed via OPML); the source shows the failure, the rest of the library works.
- **P4** Export OPML; import it again; every line says already subscribed.
- **P5** Import a small OPML of new feeds; results listed per feed.
- **P6** Mark all read on the queue; caught-up shows; entries are on the Read page.
- **P7** Switch to Oldest first; reload; the choice holds.
- **P8** On a phone: add to home screen, icon and name correct, opens standalone; queue usable at phone width.
- Keyboard-only pass over the new controls.
