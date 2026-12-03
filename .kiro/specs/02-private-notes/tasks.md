# Private Markdown Notes — Tasks

**Spec:** 02-private-notes  
**Status:** Complete (2026-12-03). Live on www.readdo.app.  
**Plan:** `docs/plans/2026-12-01_private-notes.md`

Tasks are ordered. Each ends with something a reader can do or a specific risk checked. Do not start a task until the previous task's check passes. Install dependencies only after `npm view <pkg> time --json` shows the chosen version is at least seven days old, and pin it exactly.

**Testing scope (owner, 2026-12-01).** This is an MVP with a fixed deadline. Automated tests are limited to ownership, unsafe input, and data loss, which are done for notes after T2, T3 and the small T7 below. No component tests, no extra mutation rounds, no new test infrastructure. Everything else (editor behavior, read page, layout, keyboard, mobile) is checked by a short manual pass. Keep the deploy path light: `supabase db push` runs once, in T8.

Run commands with Node 22.22.2 or newer (the owner's machine uses fnm; load it with `fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression`).

---

## T1 · Notes table, types and query helpers

**Goal:** The `notes` table exists with row-level security and explicit grants, and typed helpers cover every query the feature needs. Done with Docker and the Supabase CLI, not by hand.

**Steps:**
1. Write `supabase/migrations/0002_api_grants.sql` (grants for the three spec-01 tables) and `supabase/migrations/0003_notes.sql` (table, index, grants, four policies). **Done 2026-12-01.**
2. Apply them to the local Docker stack with `npm run db:migrate`. **Done.** Local `supabase migration list` shows 0001 to 0003.
3. Regenerate types from the local database with `npm run db:types`. **Done.** `lib/supabase/types.ts` gained the `notes` table and nothing else.
4. Add to `lib/db.ts`: `getNote`, `upsertNote`, `deleteNote` (**done with T2**), then `getReadEntries`, `getEntriesWithNotes`, `getNoteCountsBySubscription` and a `has_note` field on the new list types (**with T5 and T6**, where they are first used).

**Check:**
- `npx tsc --noEmit` and `npm run lint` pass.
- Local database: RLS is on for all four tables; `anon` has no privileges on them; `authenticated` has only select, insert, update, delete. **Verified.**
- Production is not changed by this task. It is changed once, in T8, with `supabase db push`.

---

## T1b · Migration gate on Vercel builds

**Goal:** A production deploy cannot go live while the cloud database is behind the migrations in the repo.

**Steps:**
1. `supabase/migrations/0004_schema_version.sql`: `public.schema_version()` returns the newest applied migration number (security definer, callable by `anon`, exposes nothing else). **Done.**
2. `scripts/migration-check.mjs` (logic) and `scripts/check-migrations.mjs` (entry), wired into `npm run build` as `node scripts/check-migrations.mjs && next build`. **Done.**
   - Vercel production builds fail if the database is behind, unreachable, or missing `schema_version()`. A failed production build leaves the current deployment serving.
   - Vercel preview builds warn only (previews share the cloud database).
   - Any other build (a laptop, no `VERCEL_ENV`) skips the check.
   - It uses only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key already in Vercel. No service-role key or CLI token.
3. `tests/migration-check.test.ts` covers version comparison, finding the newest local migration, and each failure message. **Done.**
4. Regenerate types (`npm run db:types`). **Done.**

**Check:**
- Run against the local stack as a simulated production build: current database passes; a fake `0099` migration fails with both versions and "run supabase db push"; the same case as a preview warns and exits 0; an unreachable database fails; with no `VERCEL_ENV` it skips. **All verified 2026-12-01.**
- `npm run build` locally still works.

**Rollout note:** the gate reads `schema_version()`, which only exists after `0004` is pushed. So the first production push must run `supabase db push` for 0002 to 0004 *before* the first deploy that includes this task. If the deploy comes first, the build fails with "push migration 0004", which is the intended safe failure.

---

## T2 · Notes API routes

**Goal:** A signed-in owner can get, save and delete a note on their own entry. Anyone else gets a 401 or a 404.

**Status:** Done 2026-12-01. `app/api/entries/[id]/note/route.ts`, `getNote` / `upsertNote` / `deleteNote` in `lib/db.ts`, `tests/notes-api.test.ts` (20 tests). Beyond the checks below, the tests also cover: invalid entry id returns 404, a body with null characters is rejected (Postgres cannot store them), length counts characters the way the database does (emoji count once), and the owner and entry come from the session and URL, never the body. Mutation check: removing the ownership check fails 3 tests; trimming the stored body fails the exact-storage test. The tests use a fake client; the real database behavior (constraint, upsert keeping `created_at`, policies) is exercised in T7.

**Steps:**
1. Create `app/api/entries/[id]/note/route.ts` with `GET`, `PUT` and `DELETE` as specified in `design.md`.
2. Each handler: `getUser()` → 401; select the entry through the session → 404 if not visible; then act.
3. `PUT`: reject a non-string `body` with 400; whitespace-only deletes; over 20,000 characters returns 400 with "Notes can be up to 20,000 characters."; otherwise store the body unchanged.
4. Add `tests/notes-api.test.ts` (mocked Supabase client, as in `tests/api-auth-and-db.test.ts`).

**Check (automated):**
- 401 on GET, PUT, DELETE with no session.
- 404, and no write call, when the entry is not visible to the caller.
- Whitespace-only PUT calls delete and returns `{ note: null }`.
- A 20,001-character PUT returns 400 and makes no write.
- A body with leading spaces and CRLF line endings is stored unchanged.

---

## T3 · Safe Markdown renderer, verified on Vercel

**Goal:** `renderMarkdown()` turns note text into safe HTML, and it deploys.

**Status:** Done 2026-12-01 on branch `notes`. `lib/markdown.ts`, `tests/markdown.test.ts` (46 tests), `markdown-it` pinned at 15.0.3 (47 days old, 0 production audit findings). The tests run 36 hostile inputs (script and iframe tags, `onerror` and `onload` handlers, `javascript:`, `data:`, `vbscript:`, `file:` and encoded or line-broken schemes, relative and protocol-relative links, image trackers, attribute-breaking quotes, payloads inside code, quotes and lists) and assert the same invariants for each: only expected tags, no event or style attributes, every `href` is http, https or mailto, nothing loads a resource. Mutation check: turning raw HTML on fails 18 tests; weakening the link allowlist fails 11. The Vercel preview of the `notes` branch built successfully. **Limit of that check:** no page imports the renderer yet, so the preview proves the package installs and the app still builds on Vercel, not that the renderer runs there. The real check is T4's preview, where the editor's Preview tab renders a note.

**Steps:**
1. Install `markdown-it` at the exact version `15.0.3`. Run `npm audit --omit=dev` after.
2. Create `lib/markdown.ts` as in `design.md` (`html: false`, images disabled, link scheme allowlist, `rel` and `target` on links).
3. Add `tests/markdown.test.ts`.
4. Create a branch, push it, and open the Vercel **preview** deployment. Confirm the production build succeeds. The renderer is exercised for real in T4; if the preview build fails here, stop and use the fallback in `design.md`.

**Check (automated):**
- `<script>alert(1)</script>` is output as escaped text, not as a tag.
- `<img src=x onerror=alert(1)>` is escaped.
- `[x](javascript:alert(1))`, `[x](data:text/html,...)` and `[x](vbscript:...)` do not produce an `href`.
- `![alt](https://example.com/a.png)` produces no `<img>`.
- `[ok](https://example.com)` produces an `<a>` with `rel` containing `noopener` and `noreferrer`.
- Headings, lists, bold, italic, code blocks and blockquotes render.

**Check (manual):** the Vercel preview build is green. **Revised 2026-12-01 (owner):** no Supabase testing on preview branches, so previews only need to build and carry no Supabase variables. The renderer's first real run on Vercel is therefore production, so its risk is contained in code: `NoteEditor` loads the renderer with a dynamic `import()` the first time the Preview tab opens, never on the server. If it fails to load on Vercel, only the Preview tab shows "not available"; the entry page, reading and note editing are unaffected. The T8 walkthrough (N1, Preview tab) is the confirmation.

---

## T4 · Note editor on the entry page

**Goal:** A reader can write, preview, save, edit and delete a note from the entry page, and it is there after a reload.

**Status:** Code done 2026-12-01 (`components/NoteEditor.tsx`, `lib/notes.ts`, entry page wiring); build, lint, type-check and the 111 automated tests pass. **Manual check below still to do** (needs `.env.local` pointing at the local stack: URL `http://127.0.0.1:54321`, not the Postgres port). If the notes query fails (for example the table is not in the database yet), the entry page shows "Notes are unavailable right now" and the entry stays readable. No component tests, per the testing-scope decision.

**Steps:**
1. Create `components/NoteEditor.tsx` as specified in `design.md`: Write/Preview tabs, Save, Delete, unsaved indicator, `aria-live` status, Ctrl/Cmd+Enter, leave-page warning.
2. In `app/(app)/entries/[id]/page.tsx`, load the note with `getNote` and render `<NoteEditor entryId initialBody />` below the content.
3. The editor must not call the read-state endpoints.

**Check (manual, `localhost:3000` or the preview):**
- Write a note, press Save: "Saved" appears; reload; the note is present and shown on the Preview tab.
- Mark the entry read; reload; the note is unchanged. Mark it unread; the note is unchanged. Save a note; the entry's read state is unchanged.
- Turn the network off and press Save: an error appears and the text stays.
- Paste 20,001 characters and press Save: an error appears and the text stays.
- Delete the note after confirming: the editor is empty after reload.
- Keyboard only: tab to the editor, type, press Ctrl+Enter to save, tab to the tabs and Delete.
- 375 px wide: no horizontal scroll, buttons reachable.

---

## T5 · Read page, nav link and caught-up link

**Goal:** With the queue at zero, a reader can get back to read entries and their notes.

**Status:** Code done 2026-12-01: `/read` page ("All read" newest-read first, "With notes" newest-edited first, deterministic tie-break on entry key), `getReadEntries` and `getEntriesWithNotes` in `lib/db.ts`, a "Note" label on cards, a "Read" nav link and a quiet "Read entries →" link on the caught-up page. Both queries were validated against the local database's real relationships. Build, lint, type-check and 111 tests pass. The manual check below is still to do. No new automated tests, per the testing-scope decision.

**Steps:**
1. Create `app/(app)/read/page.tsx`: "All read" (default) and "With notes" (`?filter=notes`) links; list with `EntryCard`; "Nothing here yet." when empty.
2. Add the optional `hasNote` label to `components/EntryCard.tsx`.
3. Add a "Read" link to `components/NavBar.tsx`.
4. Add a quiet "Read entries →" link to `components/CaughtUp.tsx`. Add nothing else to that state.

**Check (manual):**
- Mark every entry read; "You're all caught up." shows with a "Read entries →" link and no other content.
- Follow the link; the read entries appear, newest read first, with a "Note" label on the one with a note.
- The "With notes" filter lists only entries with a note, including an unread one.
- Open an entry from the list, edit its note, mark it unread; it returns to the queue.

---

## T6 · Confirm before unsubscribing a source with notes

**Goal:** Unsubscribing never silently deletes notes.

**Status:** Code done 2026-12-01: `getNoteCountsBySubscription` in `lib/db.ts` (validated against the local schema), count passed from the subscriptions page, confirmation in `SubscriptionList`. If the count cannot be fetched, the prompt warns generically instead of skipping the warning. Manual check below still to do.

**Steps:**
1. In `app/(app)/subscriptions/page.tsx`, call `getNoteCountsBySubscription` and pass `noteCounts` to `SubscriptionList`.
2. In `components/SubscriptionList.tsx`, when the count is above zero, run `window.confirm` naming the source and the number of notes before sending DELETE. Cancelling does nothing.

**Check (manual):**
- A source with a note: Unsubscribe asks first and names the note count; Cancel keeps the source and the note; OK removes both.
- A source with no notes unsubscribes with no prompt, as before.

---

## T7 · Database-level ownership test

**Goal:** Prove that a second account cannot see or change the first account's note in the database itself. **Scope trimmed 2026-12-01:** one test file, covering the new notes table and the entry it hangs on. The three spec-01 tables were checked by hand (A6) and are not re-tested here. The test is skipped unless the local-stack variables are set, so it adds nothing to `npm test` or to deploys.

**Steps:**
1. Add `tests/db-ownership.test.ts`. It runs against the **local Docker stack only**. It is skipped unless `READDO_TEST_SUPABASE_URL`, `READDO_TEST_PUBLISHABLE_KEY` and `READDO_TEST_SERVICE_ROLE_KEY` are set, and it refuses to run unless the URL's host is `127.0.0.1` or `localhost`, so it can never create users in production. It never reads `.env.local`.
2. The test uses the service-role client to create two throwaway users (emails like `readdo-test-<random>@example.invalid`, with passwords generated in the test), then signs each in with the publishable key through a separate client.
3. As user A (service role): insert a subscription, an entry and a note.
4. As user B (session client): `select` on `notes` returns no rows; `update` and `delete` on A's note change nothing; `insert` of a note against A's entry is rejected; `insert` of a note with `user_id` set to A is rejected.
5. Confirm A's note is unchanged afterwards.
6. In a `finally` block, delete both users (cascade removes their rows). Delete by user ID only, never by pattern.

**Status:** Done and passing 2026-12-01: `tests/db-ownership.test.ts`, 7 tests against the local stack, including two controls (owner can read; a user can write on their own entry) so it cannot pass just because grants are broken. It covers: another user cannot read the note or entry, cannot update or delete the note, cannot attach a note to someone else's entry (as themselves or as the owner); the database rejects empty and oversize bodies; a signed-out client sees nothing. It cleans up after itself (verified: 0 leftover users or rows). Skipped by default.

**How it runs:** `npm run db:start` (if the stack is not up), then set the three `READDO_TEST_*` variables for the test process from `supabase status -o env` (local development keys, not secrets, and not written to any file), then `npm test`. No owner action or production credential is needed.

**Check:** all assertions pass against the local stack; no rows from the test remain.

---

## T8 · Deploy, walkthrough and close

**Goal:** The PRD §9 "first addition to that loop" checkpoint passes on www.readdo.app.

**Status:** Done 2026-12-03. Migrations pushed with the CLI, production gate passed, `main` deployed (`63c61b8`). Owner confirmed the note flow works in production. N1–N7 were not each confirmed individually on the hosted app; see the closed plan.

**Steps:**
1. Run `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm audit --omit=dev`.
2. Push to `main`. Confirm the Vercel production build is green.
3. **Apply the migrations to production with the CLI** (the owner authorizes the push):
   1. **Owner, once:** `supabase login`, then `supabase link --project-ref <ref>` (the ref is the subdomain of the project URL; the CLI asks for the database password).
   2. **Owner, once:** `supabase migration repair --status applied 0001`, because 0001 was pasted into the SQL editor and the hosted history is empty.
   3. Run `supabase db push --dry-run` and read the list: it must show only 0002 and 0003.
   4. With the owner's go-ahead, run `supabase db push`.
   5. Confirm `supabase migration list` shows 0001 to 0003 on both sides, and that the reading loop still works on the hosted app (add a feed, mark an entry read) before testing notes.
4. Walk N1–N7 from `requirements.md` in a fresh browser on the hosted app. Include a second device or a second browser for N2, and the second account for N5.
5. One quick pass: keyboard-only through the editor and read page, and a 375 px mobile view of both. No new automated tests.
6. Close `docs/plans/2026-12-01_private-notes.md` and prepend a `WORKLOG.md` entry (Goal, Changes Made, Testing Done, Next Steps, Notes; add a Retro if something went wrong).

**Acceptance (all on the hosted URL):**

| Scenario | Pass condition |
|---|---|
| N1 Write and keep | Note saved, entry marked read, reload: note and read state both present |
| N2 Second device | Fresh browser shows the same note |
| N3 Back to read entries | From the caught-up page, reach the read entry and edit its note |
| N4 Unsafe content | `<script>`, `<img onerror>`, `javascript:` link in a note render inert |
| N5 Ownership | Second account gets 404 for all note requests; first account's note unchanged |
| N6 Independence | Mark read/unread and re-add the feed; note unchanged |
| N7 Failure | Failed or oversize save shows an error and keeps the text |

---

## Task ordering

```
T1 → T1b → T2 → T3 → T4 → T5 → T6 → T7 → T8
```

T8 applies the migrations to production (`supabase db push`, 0002 to 0004) before the code deploy. T1b makes the production build refuse to go live if that was skipped.

T3 must show a green Vercel preview before T4 relies on the renderer. T7 can run any time after T2, and must run before T8.

---

## What comes next (spec 03)

Remaining P0 work from PRD §9: website feed discovery, unsubscribe polish, source-specific browsing checks, OPML import and export (round-trip and repeat import), keyboard and mobile pass, then the submission rehearsal. Both discovery and OPML stay P0; if time threatens submission, bring the owner a specific proposal to defer one.
