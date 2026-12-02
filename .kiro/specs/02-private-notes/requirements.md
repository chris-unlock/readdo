# Private Markdown Notes — Requirements

**Spec:** 02-private-notes  
**Scope:** First addition to the reading loop (PRD §9), P0 "Private Markdown notes" (PRD §5)  
**Status:** Requirements approved with the proposed defaults for D1–D5 (owner, 2026-12-01). Design and tasks drafted.  
**Builds on:** `01-signed-in-reading-loop` (complete and hosted at www.readdo.app)

---

## Agreed scope

A reader can:
1. Write a private Markdown note on any feed entry.
2. Mark that entry read, and keep the note.
3. Open the same entry on a second device and find the note.
4. Reach read entries, and their notes, after the unread queue is finished.

A second account cannot read, change or delete the first account's notes, including through direct API requests.

This spec does not cover publishing or sharing notes, sharing links, note search, note export, attachments, or more than one note per entry. Those are later work (PRD §5 P1/P2).

---

## Requirements

### Writing and keeping notes

**REQ-NOTE-1.** An authenticated user can create a note on any entry they own. The note is Markdown text. The entry page is where notes are written and read.

**REQ-NOTE-2.** Each user has at most one note per entry. The user can edit it and save it again.

**REQ-NOTE-3.** Saving is an explicit action. The page shows whether the note has unsaved changes, and shows when a save succeeds or fails. A failed save must not discard the text in the editor.

**REQ-NOTE-4.** A user can delete a note. Saving an empty note deletes it, so no empty notes are stored.

**REQ-NOTE-5.** Note text is bounded server-side (proposed: 20,000 characters). Longer input is rejected with a clear message, and the text stays in the editor.

**REQ-NOTE-6.** The note is stored as the user's Markdown source, unchanged. It is not converted or rewritten on save, so a later export returns what the user typed.

### Rendering

**REQ-NOTE-7.** The user can see the note rendered as formatted text. Rendering treats note text as untrusted: raw HTML in a note is not rendered, `javascript:` and other non-HTTP(S) link targets are not clickable, and no script runs. This follows the PRD's "safe rendering for Markdown".

### Privacy and ownership

**REQ-NOTE-8.** Notes are private. Only the owning user can read, create, change or delete a note. There is no setting, link or API that makes a note visible to anyone else in this spec.

**REQ-NOTE-9.** Route handlers verify the session on every notes request. The user ID comes from the verified session, never from the request body or URL. A note request for an entry the user does not own returns 404, the same response as for an entry that does not exist, so existence is not revealed. The database enforces the same rule with row-level security as a second layer.

**REQ-NOTE-10.** A user cannot attach a note to another user's entry, even by sending that entry's ID directly.

### Relationship to read state and subscriptions

**REQ-NOTE-11.** Marking an entry read or unread never creates, changes or deletes its note. Writing a note never marks the entry read. This keeps PRD §5.2: saved items and notes are not deleted merely because an article is marked read.

**REQ-NOTE-12.** Refreshing or re-ingesting a feed never changes or deletes existing notes. Duplicate entries do not detach a note from its entry.

**REQ-NOTE-13.** Unsubscribing from a source must not silently destroy notes. See open decision D1.

### Reaching read entries

**REQ-NOTE-14.** After the unread queue is finished, the user can reach entries they have already read and open them, with their notes. The "You're all caught up." state stays honest: it still shows nothing in place of the queue, and the way back to read entries is a quiet link, not new content.

**REQ-NOTE-15.** The list of read entries shows, for each entry: title, source, publication date, and whether it has a note. The user can open an entry from this list and mark it unread again. See open decision D2 for ordering.

**REQ-NOTE-16.** The user can see which of their entries have notes, so a note written months ago is findable without opening every entry. At minimum, a "with notes" view lists entries that have a note.

### Cross-device

**REQ-NOTE-17.** Notes are stored server-side. Signing in on a second device or a fresh browser shows the same notes. No note is kept only in the browser. Unsaved text in an open editor is allowed to live only in the browser until saved.

### Non-functional

**REQ-NOTE-NF-1.** The notes editor is usable on a desktop browser and in a mobile browser viewport (375 px wide) without horizontal scrolling.

**REQ-NOTE-NF-2.** The editor, save, delete and view-mode controls are reachable and operable by keyboard. The editor has a visible label. Save and error results are announced to assistive technology.

**REQ-NOTE-NF-3.** Notes add no advertising, recommendation, social or engagement features, and show no counts or streaks.

---

## Acceptance scenarios

These map to PRD §8 scenario 5 and the §9 "first addition to that loop" checkpoint.

| # | Scenario | Pass condition |
|---|---|---|
| N1 | Write and keep | Reader writes a Markdown note on an entry, saves it, marks the entry read, reloads. The note is still there and the entry is read. |
| N2 | Second device | The same account in a fresh browser opens that entry and sees the note. |
| N3 | Back to read entries | With the queue at zero, the reader follows a link from the caught-up page to read entries, opens the one with the note, and edits the note. |
| N4 | Unsafe note content | A note containing `<script>`, `<img onerror=...>` and a `javascript:` link renders as inert text or plain link-less text. Nothing executes. |
| N5 | Ownership | A second account's session cannot read, create, edit or delete the first account's note: direct requests return 404, and the first account's note is unchanged. |
| N6 | Independence | Marking the entry unread, then read, and re-adding the feed URL's entries leaves the note unchanged. |
| N7 | Failure | A save that fails (offline, or text over the limit) shows an error and keeps the typed text. |

---

## Verification (proportionate to the risk)

- **Automated:** note ownership (second user gets 404 and no change), 401 without a session, over-length rejection, empty save deletes, Markdown rendering strips scripts and unsafe links, re-ingest leaves notes alone. These are the failure modes that are easy to reintroduce.
- **Database-level ownership test:** spec 01 verified A6 by hand only. This spec adds a two-user test against a Supabase project. It needs credentials the owner provides outside the repo.
- **Manual:** hosted walkthrough N1–N7 in a fresh browser, plus a keyboard-only pass and a 375 px mobile pass over the editor.

---

## Decisions (resolved 2026-12-01: owner chose the proposed default for each)

The options and reasoning are kept below for the record.

**D1. What happens to notes when a user unsubscribes?** Today, unsubscribing deletes the subscription and, through cascading deletes, its entries. That would silently delete notes.
- (a) Warn and confirm: "This also deletes N notes", then delete. Smallest change; the user decides knowingly.
- (b) Keep entries that have notes (and their source name) after unsubscribe. Safest for the reader, but adds a new "orphaned source" state and more schema and UI.
- **Proposed default: (a) for this spec**, with (b) noted as later work. Export (PRD §5 P1) is the longer-term protection.

**D2. Order of the read-entries list.** PRD §4 requires a deterministic ordering rule.
- (a) Most recently read first (`read_at` descending, then entry key). Best for "I just finished that, let me add a note".
- (b) Publication time, matching the unread queue.
- **Proposed default: (a)**, since this list is an archive and not a queue.

**D3. Editor behavior.** Proposed defaults: plain text area, explicit Save button (Ctrl/Cmd+Enter also saves), a Write / Preview toggle, no autosave. Autosave would hide failures and conflict with REQ-NOTE-3.

**D4. Markdown renderer.** This needs a new dependency or a hand-built subset. The choice belongs in design, with an exact-version age check per project rules. Requirement: it must satisfy REQ-NOTE-7.

**D5. Notes view.** Proposed default: one "Read" page with an "All read" and "With notes" filter, linked from the nav and from the caught-up state. Alternatives: a separate "Notes" page, or a note indicator only.

---

## Deferred

- Publishing a note or sharing a link (PRD §5.3, P1). Notes stay private; the table design should not block a later explicit "publish" action.
- Notes export (PRD P1; required before billing).
- Search across notes.
- Multiple notes per entry, tags, attachments.
- Saving arbitrary URLs and attaching notes to them (PRD P1).
