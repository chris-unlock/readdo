# Spec 03 — Complete P0

**PRD:** §5 capability table (P0 rows), §9 "Complete the remaining P0 work"  
**Follows:** spec 01 (reading loop), spec 02 (private notes)  
**Deadline:** December 4, 2026, 2:00 PM Pacific. Feature cutoff 8:00 PM PT December 3; submission work from 10:00 AM PT December 4.

## Scope

Refresh and failed-source state, website feed discovery, OPML import and export, mark all read, sort order, installable web app (manifest), keyboard and mobile pass. Owner added sort order and the manifest to P0 on 2026-12-03.

Out of scope: saved URLs, full data export, sharing, social, background polling, folders.

## Refresh

**REQ-REF-1.** The reader can refresh all sources (queue header, caught-up screen, subscriptions page) or one source (source page). Fetching happens only on subscribe and on explicit refresh.

**REQ-REF-2.** Refresh adds new entries only. Existing entries keep their identity, read state and notes. An entry that has left the feed stays in the library.

**REQ-REF-3.** A failed refresh keeps every previously loaded entry, records a short reader-facing reason and time, and does not affect other sources. The next successful refresh clears it.

**REQ-REF-4.** A source whose last refresh failed is marked on the subscriptions page and its source page. The queue shows a quiet notice with a link when any source is failing. The caught-up message stays as it is.

**REQ-REF-5.** Refresh uses the same safe fetch policy as subscribe. A single request is bounded in time; sources refreshed within the last 2 minutes are skipped by refresh-all. The result says how many new entries arrived and how many sources failed.

## Website discovery

**REQ-DISC-1.** The add-feed field accepts a feed URL or a website URL. A bare domain (`example.com`) is treated as `https://example.com`.

**REQ-DISC-2.** For an HTML page, Readdo uses the page's advertised RSS/Atom `<link rel="alternate">`, resolved against the final page URL. If there is none, it tries a short list of common feed paths on the same origin.

**REQ-DISC-3.** Every URL fetched during discovery, including discovered links and redirects, passes the safe fetch policy. A discovered link to a private or non-HTTP(S) address is refused.

**REQ-DISC-4.** The stored feed URL is the discovered feed's URL, so adding a site and then its feed is reported as already subscribed. If no feed is found the reader sees: "We couldn't find a feed on that page. Try the feed's own URL."

## OPML

**REQ-OPML-1.** Export downloads the reader's subscriptions as an OPML 2.0 file (title, feed URL, site URL), properly escaped. It works with zero subscriptions.

**REQ-OPML-2.** Import accepts an OPML file up to 1 MB. Folders are flattened. Outlines without an HTTP(S) `xmlUrl` are skipped and reported.

**REQ-OPML-3.** Import subscribes to at most 50 new feeds per file (`OPML_IMPORT_LIMIT`). Feeds already in the library are reported "already subscribed" and not fetched. Each new feed is fetched under the safe fetch policy without discovery. The reader sees one result line per feed: added, already subscribed, failed (reason), or not attempted (over the limit or out of time, import again to continue).

**REQ-OPML-4.** Importing the same file twice creates no duplicate subscriptions or entries and leaves read state and notes unchanged.

**REQ-OPML-5.** The OPML parser does not expand entities or load external resources. A file with a DOCTYPE is rejected.

## Queue controls

**REQ-Q-1.** "Mark all read" on the queue marks the entries shown; on a source page it marks that source's unread entries. It asks for confirmation with the count. Entries marked this way remain reachable from the Read page and can be marked unread individually.

**REQ-Q-2.** Mark all read affects only the caller's own entries, including when the request names entry IDs that belong to someone else.

**REQ-Q-3.** The queue and source pages offer Newest first (default) and Oldest first. The choice persists across visits on that device. Order is `published_at`, then entry id as a stable tie-break, reversed together for Oldest first. No other ordering exists.

## Installable app

**REQ-PWA-1.** Readdo has a web app manifest (name, short name, start URL `/`, standalone display, theme colours) and original icons, including an Apple touch icon, so it can be added to a phone home screen.

**REQ-PWA-2.** The manifest and icons load without a session. The proxy (Next 16 rename of `middleware.ts`) still redirects every app page to sign-in when signed out.

## Keyboard and mobile

**REQ-A11Y-1.** Every control added in this spec is reachable and operable by keyboard with a visible focus indicator, and result messages are announced (`role="status"`).

**REQ-A11Y-2.** At 375 px width, the queue, source page, subscriptions page (including import results) and entry page have no horizontal scrolling and tap targets are at least 40 px tall.

## Verification

- Automated (owner preference: ownership, unsafe input, data loss only): refresh preserves read state and notes and survives failure; discovery refuses private discovered links; OPML rejects entity tricks and non-HTTP URLs and does not duplicate on repeat import; mark all read cannot touch another user's entries; proxy lets manifest and icons through signed out.
- Hosted walkthrough P1–P8 (tasks.md) on www.readdo.app after `supabase db push` of 0005.
