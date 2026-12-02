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

## Risks

| Risk | Mitigation |
|---|---|
| Note rendering becomes an XSS path | Render Markdown without raw HTML; test script, `onerror` and `javascript:` inputs |
| Unsubscribe silently deletes notes | Decision D1; confirm dialog at minimum |
| Ownership gap on a new table | RLS plus route-level check plus a two-user DB test |
| New dependency fails only on Vercel (as jsdom did) | Prefer a renderer with no ESM-only or native dependencies; deploy a preview and exercise the route before relying on the local build |
| Time: submission is December 4, 2:00 PM Pacific | Notes before OPML/discovery per owner priority; keep UI minimal |

## Status

Open. Requirements approved (defaults for D1–D5). Design and tasks (T1–T8) drafted in the spec; ready to start T1 on the owner's go-ahead.
