# Signed-In Reading Loop — Requirements

**Spec:** 01-signed-in-reading-loop  
**Scope:** First hosted checkpoint (PRD §9)  
**Status:** Requirements review

---

## Agreed scope

A judge can:
1. Sign in through an established auth provider.
2. Add two public feed URLs and see entries appear.
3. Open an attributed entry and read it.
4. Mark entries read until the queue reaches zero and "You're all caught up." is displayed.
5. Sign into the same account in a fresh browser and find the same subscriptions and read state.

This spec does not cover private notes, website feed discovery, OPML, or social features. Those come next.

---

## Requirements

### Authentication

**REQ-AUTH-1.** The app must authenticate users via email magic link or one-time code (Supabase Auth + Resend). Users create their own accounts and sign back in from any device with just their email. No developer presence is required for a judge to sign in.

**REQ-AUTH-2.** Sessions must persist across browser tabs and survive a page reload. A fresh browser window must prompt sign-in if no valid session cookie exists.

**REQ-AUTH-3.** Server-side route handlers must verify the authenticated user's identity on every request that reads or writes user data. The user ID is taken from the verified Supabase session (`supabase.auth.getUser()`), never from the request body or URL params.

---

### Feed subscription

**REQ-SUB-1.** An authenticated user can submit a URL and subscribe to a valid RSS or Atom feed at that URL. The URL must be an HTTP or HTTPS address.

**REQ-SUB-2.** On subscribe, the server fetches the feed server-side and stores the ten most recent entries by publication date, newest first. Where `pubDate`/`<published>` is absent, `<updated>` is used; where that is also absent, the fetch timestamp is recorded.

**REQ-SUB-3.** Each stored entry carries: a stable de-duplication key (the feed entry's `<id>` or `<guid>`, falling back to the entry link URL), the source feed ID, title, entry link URL, author (if present), publication timestamp, the full parsed entry object in a JSONB field (`raw_content`), and a Readability-extracted, sanitized HTML string (`content_readable`) for display in the reading view.

**REQ-SUB-4.** The server must reject non-HTTP(S) URLs and URLs that resolve to private/internal network addresses (RFC 1918, loopback, link-local). This check applies at fetch time, after DNS resolution.

**REQ-SUB-5.** A subscription and its entries belong to the subscribing user. No other authenticated user may read, modify, or delete them through the API.

**REQ-SUB-6.** An authenticated user can unsubscribe from a feed. Unsubscribing removes the subscription record; retained read-state data may be pruned asynchronously but must not surface to the user after unsubscribe.

---

### Reading queue

**REQ-QUEUE-1.** The unread queue shows all unread entries across all of the user's subscriptions, sorted by publication timestamp ascending (oldest unread first). Ties broken by stable entry key lexicographic order.

**REQ-QUEUE-2.** The user can browse a single subscription's entries separately from the unified queue.

**REQ-QUEUE-3.** Opening an entry displays the entry title, source name, publication date, author (if available), the original link, and the Readability-extracted content (`content_readable`). If `content_readable` is empty, a prominent link to the original article is shown instead. Opening an entry does not mark it read automatically.

**REQ-QUEUE-4.** The user can explicitly mark any entry read. The user can mark an already-read entry unread (reversible action).

**REQ-QUEUE-5.** When the unread count across all subscriptions reaches zero, the app displays "You're all caught up." and no content is inserted in place of the finished queue.

**REQ-QUEUE-6.** Read state persists server-side and is scoped to the user. Reloading the page or opening a new browser session must show the same read state.

---

### Cross-device consistency

**REQ-CROSS-1.** Signing into the same account on a second device (or fresh browser) retrieves the same subscription list and the same per-entry read state from the server. No local-only state is used for subscriptions or read status.

---

### Error handling

**REQ-ERR-1.** A URL that is unreachable, returns a non-feed content type, or contains a malformed feed produces a clear, specific error message for that subscription attempt. It must not break existing subscriptions.

**REQ-ERR-2.** Network response size is bounded server-side (suggested: 5 MB per feed fetch). Feeds exceeding the limit are rejected with an error; the user's existing subscriptions are unaffected.

---

### Non-functional

**REQ-NF-1.** The reading interface is usable in a desktop browser and functional (readable, scrollable, interactive) in a mobile browser viewport.

**REQ-NF-2.** Core actions (subscribe, mark read, navigate entries) are reachable by keyboard.

**REQ-NF-3.** Feed-supplied HTML is sanitized server-side at ingest time using an allowlist (`sanitize-html`). The sanitized `content_readable` string is what gets stored and rendered — no raw feed HTML is passed to the browser unsanitized. No `<script>`, event handler attributes, or `javascript:` hrefs survive sanitization.

---

## Acceptance scenarios

These map directly to PRD §8 scenarios 1–4 and the §9 checkpoint.

| # | Scenario | Pass condition |
|---|---|---|
| A1 | First read | New user subscribes to a feed, sees entries, opens one, marks it read; state persists on reload. |
| A2 | Chronological truth | Entries from two sources appear sorted oldest-first with no promoted content inserted. |
| A3 | Actual completion | Marking the last unread entry done shows "You're all caught up." with no replacement stream. |
| A4 | Feed failure | A bad URL produces a user-readable error; other subscriptions continue working. |
| A5 | Cross-device | Same account in a fresh browser shows the same subscriptions and read state. |
| A6 | Ownership | Direct API requests with a second account's session cannot read or mutate the first account's data. |

---

## Deferred to next spec

- Private Markdown notes (PRD §9 "first addition to that loop")
- Website feed discovery (enter a homepage URL, discover the feed)
- OPML import/export
- Explicit refresh / polling
- Unread count badge and source-specific browse count
