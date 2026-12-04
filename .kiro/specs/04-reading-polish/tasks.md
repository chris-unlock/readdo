# Spec 04 — Reading flow, data export, design refresh

**Owner decision (2026-12-03, 2:30 PM PT):** do items 1–5 from the post-P0 assessment. Design direction: an updated throwback to classic feed-reader vibes (original assets only; no Google Reader name, logo or other third-party branding, PRD §2). Feature cutoff 8 PM PT; submission work from 10 AM PT December 4.

Out of scope: saved URLs, sharing and social, background polling.

## Requirements

**REQ-KB-1.** On the queue, source page and Read page: `j` / `k` move a visible selection down / up the entry list, `o` or Enter opens the selected entry, `m` toggles read state of the selected entry, `r` refreshes (queue: all; source page: that source). `?` opens a short help dialog listing the keys; Escape closes it.
**REQ-KB-2.** On the entry page: `j` / `k` go to the next / previous entry in the reader's current list order, `m` toggles read, `v` opens the original in a new tab, `u` returns to the list, `?` shows help.
**REQ-KB-3.** Shortcuts never fire while typing in an input, textarea, select or contenteditable (the note editor), or with Ctrl/Meta/Alt held. The selected entry is exposed to assistive technology (`aria-current` or focus moves to it) and scrolled into view. Native Tab order is unchanged.
**REQ-NEXT-1.** The entry page has "Mark read and next" which marks the entry read and opens the next unread entry in the queue's sort order. When none is left it goes to the queue, which shows "You're all caught up." Opening an entry does not mark it read on its own (PRD §10 default).
**REQ-OPT-1.** Mark read / unread updates the button and card immediately. If the request fails, it reverts and announces the failure in `role="status"`. Repeated clicks while a request is in flight do not send conflicting requests.
**REQ-EXP-1.** "Export all my data" downloads one file the reader can open without Readdo: subscriptions (title, feed URL, site URL), every note (Markdown body exactly as stored, entry title, link, source, published date, note updated date), and read entries (title, link, source, read date). Format: a single JSON file with a `version` field, plus a separate Markdown file of notes. OPML export stays as is.
**REQ-EXP-2.** Export includes only the caller's data (route-level user filter on top of RLS). 401 signed out. No private data in logs.
**REQ-DES-1.** Design refresh: classic-reader layout cues (a left source list on desktop with unread counts, dense scannable entry rows, a clear reading pane), modern type, spacing and dark mode; mobile keeps a single column with the source list reachable. Original wordmark and icon. All existing accessibility rules (`.kiro/steering/ui-accessibility.md`) still hold: 40 px targets, visible focus, 375 px with no horizontal scroll, 4.5:1 contrast.

## Design brief (draft, from Mobbin references; owner to approve)

References (structure only, no assets copied): Matter library list and left rail, Superhuman Mail dense rows with unread dots and month grouping, Substack subscriptions list, Digg (counter-example: trending, discovery panels and counts we must not use).

- Left rail on desktop: wordmark, then All unread (count), Read, Notes, Subscriptions, then the source list with per-source unread counts. Mobile: top bar plus a Sources list page; no drawer that traps focus.
- Entry list: dense rows. Desktop row: source, bold title, grey snippet, right-aligned date, unread dot. Mobile: two lines. Read rows fade. j/k selection shows a tinted row with a left accent bar.
- Day headings ("Today", "Yesterday", "Dec 1") between rows, which reinforces chronology.
- Reading view: centred column about 68ch, larger body type, source and date above the title, actions in one quiet bar.
- Letter avatars for sources (no third-party favicon requests from the browser).
- Original wordmark. No Google Reader marks, multicolour logo or its light-blue selection colour.
- Excluded on purpose: trending, discovery panels, upvotes, upsells, celebratory toasts, eyebrows, taglines and explanatory sentences (owner, 2026-12-03; see ui-accessibility.md "Visual direction").

Palette and type (proposal after owner feedback): white page; light grey chrome (rail and toolbar) with 1 px hairline borders; classic link blue for unread titles and links, titles turning grey once read; a pale yellow highlight for the selected row; unread counts in bold as "(12)". System sans stack (Helvetica, Arial, Segoe UI) replacing Geist; 14 px UI, 17 px article. Square-ish corners (2 px), flat bordered buttons, no shadows or pills.

## Tasks

- **T1 Reading flow** (REQ-KB, REQ-NEXT, REQ-OPT). Agent track A.
- **T2 Data export** (REQ-EXP). Agent track B.
- **T3 Design refresh** (REQ-DES). Starts after T1 merges; brief from Mobbin research and owner review of screenshots.
- **T4 Integration and review** (orchestrator): full checks, `readdo-reviewer`, Playwright pass at 375 px and 1280 px on the hosted app.

## Verification

Automated: export ownership (local DB two-user test), keyboard handler ignores typing in the note editor, optimistic revert on failure. Manual: hosted keyboard-only run through the queue (open, mark read and next, to caught-up), export download opened and inspected, design screenshots reviewed by the owner.
