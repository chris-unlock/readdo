# Plan: Private Markdown Notes

**Date:** 2026-12-01  
**Spec:** `.kiro/specs/02-private-notes/`  
**Deadline:** December 4, 2026, 2:00 PM Pacific  
**Follows:** `2026-12-01_reading-loop-build.md` (closed)

---

## Goal

Deliver PRD §9 "first addition to that loop": write a private Markdown note, mark the entry read, find the note from a second device, and reach read entries after the queue is finished. A second account must not be able to read or change the note, including by direct request.

## Scope

Exactly what the spec says. No sharing, no publishing, no export, no search.

## Working order (requirements-first, per PRD §10)

1. Requirements review with the owner (this step). Open decisions D1–D5 need answers.
2. Design: table and RLS, API shape, Markdown renderer choice with version-age check, read-entries page.
3. Tasks, each ending in something a reader can do or a risk checked.
4. Build, test, deploy, hosted walkthrough N1–N7.
5. Close this plan; prepend a worklog entry.

## Decisions recorded

- **Database workflow (owner request, 2026-12-01):** schema changes are CLI migrations against the local Docker stack, then `supabase db push` to production. No SQL pasted into the dashboard. See `.kiro/steering/database.md`.
- **Explicit grants:** migration 0001 left the API roles without table privileges on a fresh project (new Supabase default). `0002_api_grants.sql` fixes that for the existing tables; `0003_notes.sql` carries its own grants. `anon` gets nothing.
- **Ownership test runs locally:** T7 targets the Docker stack and refuses non-local hosts, so it needs no production credentials.
- **Deploy gate (owner request, 2026-12-01):** a Vercel production build fails if the cloud database is behind the repo's migrations, using a public `schema_version()` function (migration 0004) and the publishable key. Preview builds warn only. Task T1b in the spec.
- **Production alignment:** the hosted history is empty because 0001 was applied by hand. One-time `supabase migration repair --status applied 0001` after the owner links the project.

## Risks

| Risk | Mitigation |
|---|---|
| Note rendering becomes an XSS path | Render Markdown without raw HTML; test script, `onerror` and `javascript:` inputs |
| Unsubscribe silently deletes notes | Decision D1; confirm dialog at minimum |
| Ownership gap on a new table | RLS plus route-level check plus a two-user DB test |
| New dependency fails only on Vercel (as jsdom did) | No Supabase testing on preview branches (owner decision), so the renderer is loaded lazily by the Preview tab only; a Vercel failure disables the preview, not the page. Confirmed in the T8 production walkthrough |
| Time: submission is December 4, 2:00 PM Pacific | Notes before OPML/discovery per owner priority; keep UI minimal |

## Status

Open. Requirements approved (defaults for D1–D5). Design and tasks (T1–T8) drafted in the spec; ready to start T1 on the owner's go-ahead.
