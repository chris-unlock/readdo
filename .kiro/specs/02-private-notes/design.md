# Private Markdown Notes — Technical Design

**Spec:** 02-private-notes  
**Status:** Draft for review (2026-12-01). Decisions D1–D5 from requirements are resolved with the proposed defaults.

---

## Guiding constraint

The smallest change that lets a reader keep a private Markdown note against an entry, find it from another device, and reach read entries after the queue is finished. Ownership must hold at the route and at the database (REQ-NOTE-8 to 10). Note text is untrusted when rendered (REQ-NOTE-7).

Everything from spec 01 stays as built. This spec adds one table, three route handlers, one library module, one editor component and one page.

---

## Decisions

| Ref | Decision | Reason |
|---|---|---|
| D1 | Unsubscribe asks for confirmation when the source has notes: "This also deletes N notes." No schema change. | Smallest change that stops silent loss. Keeping entries after unsubscribe needs an orphaned-source state; defer. |
| D2 | Read list is ordered `read_at DESC, entry_key ASC`. The "With notes" list is ordered `updated_at DESC`. | Both are archives, not queues. Both have a deterministic tie-break. |
| D3 | Plain `<textarea>`, explicit Save, Ctrl/Cmd+Enter saves, no autosave. **Revised after the production walkthrough (owner, 2026-12-03):** no Write / Preview tabs. With no note, the editor is open ("Save note"). A saved note is shown formatted with "Edit" and "Delete"; editing shows "Save" and "Cancel". | A visible save result keeps REQ-NOTE-3 honest. Autosave hides failures. The tabs read as "new" and "preview" when the second view is really the saved note. |
| D4 | `markdown-it` 15.0.3, exact pin, `html: false`. Details below. | Escapes raw HTML by construction, ships a CommonJS build, small. Chosen after the jsdom/Vercel failure to avoid ESM-only server dependencies. |
| D5 | One `/read` page with an "All read" and a "With notes" filter, linked from the nav and from the caught-up state. | One route covers REQ-NOTE-14 to 16. |

---

## Data model

Two new migrations, both applied with the Supabase CLI (see "Database workflow" below):

- `supabase/migrations/0002_api_grants.sql`: explicit table grants for the three spec-01 tables. New Supabase projects no longer auto-grant table access to the API roles, so without this file a fresh project built from the repo returns "permission denied". It gives `authenticated` select/insert/update/delete, gives `service_role` full access, and removes everything from `anon` (the app never touches these tables without a session).
- `supabase/migrations/0003_notes.sql`: the notes table, its grants and its policies, shown below.

```sql
-- 0003_notes.sql (grants and revokes omitted here; see the file)
CREATE TABLE IF NOT EXISTS notes (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id   uuid NOT NULL REFERENCES feed_entries(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);

CREATE INDEX IF NOT EXISTS notes_user_updated
  ON notes (user_id, updated_at DESC, entry_id ASC);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

-- Read, update and delete: own rows only.
CREATE POLICY "owner read" ON notes FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY "owner update" ON notes FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "owner delete" ON notes FOR DELETE
  USING (user_id = auth.uid());

-- Insert: own row, and only against an entry the user can see (REQ-NOTE-10).
-- feed_entries has its own owner policy, so the subquery only matches the caller's entries.
CREATE POLICY "owner insert" ON notes FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM feed_entries e WHERE e.id = entry_id)
  );
```

Notes:
- `PRIMARY KEY (user_id, entry_id)` enforces one note per entry per user (REQ-NOTE-2). It mirrors `read_states`.
- The `CHECK` on `body` backs REQ-NOTE-4 and REQ-NOTE-5 in the database: no empty notes, no oversize notes, even if a route is wrong.
- `body` holds the Markdown source exactly as typed (REQ-NOTE-6). No rendered copy is stored.
- `ON DELETE CASCADE` from `feed_entries` is why unsubscribing deletes notes (decision D1). Re-ingesting a feed uses `ignoreDuplicates`, which never deletes or replaces an entry row, so notes are not touched (REQ-NOTE-12).
- The table has no column or policy that allows another user to read a note. A later "publish" feature adds its own table or column; nothing here blocks it.

---

## Database workflow (Docker and the Supabase CLI)

Schema changes are migration files, applied with the Supabase CLI. Nothing is pasted into the SQL editor.

| Step | Command | Where |
|---|---|---|
| Start the local stack (Docker) | `npm run db:start` | local |
| Apply pending migrations | `npm run db:migrate` (`supabase migration up --local`) | local; keeps local data |
| Regenerate types | `npm run db:types` | local; writes `lib/supabase/types.ts` |
| Start over from migrations only | `supabase db reset` | local; wipes local data, so ask first |
| Link to the hosted project | `supabase login`, then `supabase link --project-ref <ref>` | owner, once |
| Align history for 0001 | `supabase migration repair --status applied 0001` | owner, once (0001 was applied by hand) |
| Preview the production change | `supabase db push --dry-run` | hosted; read-only |
| Apply to production | `supabase db push` | hosted; needs the owner's go-ahead |

Why the `repair` step: migration 0001 was pasted into the SQL editor, so the hosted project's migration history is empty. Without the repair, `db push` would try to run 0001 again and fail on its `CREATE POLICY` statements.

What `db push` changes in production: it creates `notes`, grants `authenticated` the four row privileges, and revokes `anon` access and the extra `TRUNCATE`, `REFERENCES` and `TRIGGER` privileges the platform's old defaults gave the API roles. Row-level security already blocked `anon`, so this tightens an unused path. It does not change any rows.

**Deploy gate.** `npm run build` runs `scripts/check-migrations.mjs` first. On a Vercel production build it calls the public RPC `schema_version()` (migration `0004`) with the publishable key already in the build environment and compares the answer with the highest-numbered file in `supabase/migrations/`. If the database is behind, unreachable, or lacks the function, the build fails and the live deployment keeps serving. Preview builds warn only, and builds outside Vercel skip the check. Chosen over Vercel's Ignored Build Step because that step skips builds with inverted exit codes and leaves canceled deployments, and over an automatic `db push` in the build because that would need database credentials in Vercel and would make production changes without the owner's go-ahead.

The local stack runs from `supabase/config.toml` (project id `readdo`, ports 54321 and up). Other Supabase stacks on the machine belong to other projects and are not touched.

The ownership test (T7) runs against the local stack, so it needs no production credentials and creates no users in production.

---

## API surface

All handlers call `supabase.auth.getUser()` first and return 401 with no session. The user ID comes from that call only.

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/entries/[id]/note` | 200 `{ note: { body, updatedAt } \| null }`. 404 if the entry is not visible to the caller. |
| PUT | `/api/entries/[id]/note` | Body `{ body: string }`. Saves the note. Whitespace-only body deletes it and returns `{ note: null }`. Over 20,000 characters returns 400 with a message. 404 if the entry is not visible. |
| DELETE | `/api/entries/[id]/note` | Deletes the caller's note. 200 whether or not one existed. 404 if the entry is not visible. |

**Ownership check.** Each handler first selects the entry through the user's session (`feed_entries` where `id = [id]`). Row-level security returns nothing for another user's entry, so the handler returns 404, which is the same response as for an ID that does not exist (REQ-NOTE-9). This is the same pattern as `/api/entries/[id]/read`. The database policies above are the second layer.

**Source is preserved.** The handler checks "is this only whitespace" to decide on delete, but stores `body` unchanged otherwise, including leading and trailing whitespace and line endings (REQ-NOTE-6).

**Save semantics.** The PUT upserts on `(user_id, entry_id)` and sets `updated_at` in the handler. `created_at` is left alone on updates.

Server components (the entry page, the read page, the subscriptions page) read through the helpers in `lib/db.ts`, not through these routes.

---

## Query helpers (`lib/db.ts`)

| Helper | Returns |
|---|---|
| `getNote(supabase, entryId)` | `{ body, updated_at } \| null` |
| `upsertNote(supabase, entryId, body)` | void; throws on error |
| `deleteNote(supabase, entryId)` | void |
| `getReadEntries(supabase)` | entries joined to `read_states`, ordered `read_at DESC, entry_key ASC`, each with `read_at` and `has_note` |
| `getEntriesWithNotes(supabase)` | entries joined to `notes`, ordered `updated_at DESC, entry_key ASC`, each with `is_read` and `has_note` |
| `getNoteCountsBySubscription(supabase)` | `Record<subscriptionId, count>` for the unsubscribe confirmation |

Each helper also reads the user from `supabase.auth.getUser()`, as the existing helpers do, so ownership is applied in the app layer as well as by row-level security.

---

## Markdown rendering

New module `lib/markdown.ts`, imported by the editor's Preview tab (client) and by tests.

```ts
const md = new MarkdownIt({ html: false, linkify: true, typographer: false })
md.disable('image')                       // no remote image loads from note text
md.validateLink = (url) => /^(https?:|mailto:)/i.test(url.trim())
// links: add target="_blank" rel="noopener noreferrer nofollow"
```

- `html: false` means raw HTML in a note is escaped and shown as text, so `<script>` and `<img onerror>` cannot run.
- `validateLink` allows only `http:`, `https:` and `mailto:`. `javascript:`, `data:` and `vbscript:` targets are shown as plain text. Relative links are not clickable either.
- Images are disabled so a note cannot trigger a request to a third-party server when opened (privacy).
- The output is rendered with `dangerouslySetInnerHTML` inside the same `prose` container the reading view uses. Output is safe by construction, and the tests in T3 try the known bad inputs.
- `sanitize-html` is deliberately not run on notes. It pulls `postcss` into the browser bundle for little gain here.

**Dependency check.** `markdown-it` 15.0.3 was published 2026-10-16, which is more than seven days ago. The package exposes both `import` and `require` entries (`dist/markdown-it.cjs.js`). Its dependency `entities` is ESM-only, so a Vercel-only failure is possible. Preview branches are not used for Supabase testing (owner decision), so the editor loads the renderer lazily: a dynamic `import()` the first time the Preview tab opens, never during server rendering. A failure on Vercel then disables only the Preview tab, and the T8 walkthrough confirms it in production. If it fails there, the fallback is `marked` with the same options, or a small hand-written subset.

---

## UI

```
app/(app)/
  read/page.tsx              — read entries; ?filter=notes shows entries with notes
  entries/[id]/page.tsx      — adds <NoteEditor> under the reading view
components/
  NoteEditor.tsx             — client: textarea, Write/Preview tabs, Save, Delete, status
  EntryCard.tsx              — optional `hasNote` shows a "Note" label
  CaughtUp.tsx               — adds a quiet "Read entries" link
  NavBar.tsx                 — adds "Read" link
  SubscriptionList.tsx       — confirm before unsubscribing when the source has notes
lib/markdown.ts
```

**NoteEditor.** The entry page loads the note on the server and passes `initialBody` to the editor. Behavior:
- Opens on the Preview tab when a note exists, and on the Write tab when it does not.
- Shows "Unsaved changes" when the text differs from the last saved text. Warns on leaving the page with unsaved changes.
- Save sends PUT. Success shows "Saved" and updates the saved baseline. Failure shows the error and keeps the text (REQ-NOTE-3, N7).
- Delete asks for confirmation, then sends DELETE and clears the editor. Saving whitespace-only text also deletes (REQ-NOTE-4).
- Status text sits in an `aria-live="polite"` region. The textarea has a visible `<label>`. Tabs are real buttons with `aria-pressed` or `role="tablist"` semantics. Ctrl/Cmd+Enter saves (REQ-NOTE-NF-2).
- Does not call the read-state endpoints (REQ-NOTE-11).

**Read page.** Two filter links: "All read" (default) and "With notes". Each row uses `EntryCard`, so the existing mark-unread button works there (REQ-NOTE-15). The page shows a plain "Nothing here yet." message when the list is empty. It adds no recommendations or counts (REQ-NOTE-NF-3).

**Caught-up state.** Gains one quiet text link, "Read entries →", under the existing "Browse subscriptions →" link. Nothing else changes, so the state still holds only the finished-queue message (REQ-NOTE-14).

**Unsubscribe.** The subscriptions page passes note counts to `SubscriptionList`. When a source has one or more notes, `window.confirm("Unsubscribe from <title>? This also deletes N note(s).")` runs before the DELETE. With no notes, behavior is unchanged. This is a UI guard; a direct API call by the owner still deletes their own data without it.

---

## Verification design

| Risk | Check |
|---|---|
| Another user reads or changes a note | Route tests: 404 when the entry is not visible, no write call made. Database test (T7): two real users, direct table access, all four tables |
| No session | Route tests: 401 on GET, PUT, DELETE |
| Oversize or empty note | Route tests: 400 over 20,000; whitespace-only deletes |
| Source altered on save | Route test: stored body equals sent body, including whitespace |
| Unsafe Markdown | Renderer tests: `<script>`, `<img onerror>`, `javascript:`, `data:` links, `![]()` images |
| Re-ingest touches notes | Existing duplicate-entry test (`ignoreDuplicates`) plus a note in the database test |
| Preview-only deploy failure | T3: push a branch, open the Vercel preview, render a note |
| Reading comfort, keyboard, mobile | Short manual pass in T8 |

---

## Not in this design

Publishing or sharing notes, notes export, note search, multiple notes per entry, tags, attachments, autosave, keeping entries after unsubscribe.
