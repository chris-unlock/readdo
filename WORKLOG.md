# Readdo worklog

## 2026-12-01 · Design revision — Supabase Auth, Resend, full content storage

**Goal.** Update spec and plan to reflect owner-directed stack changes.

**Changes Made.**
- Replaced Clerk with Supabase Auth + Resend (magic link / OTP) in `design.md`, `requirements.md`, `tasks.md`, and the build plan.
- Changed feed content storage from plain-text excerpt (500 chars) to full entry in `raw_content` JSONB + `content_readable` (Readability-extracted, sanitize-html-cleaned HTML) stored at ingest time.
- Updated reading view: renders `content_readable` in a prose container; falls back to "View original" link if null/short.
- Updated T3 (ingest pipeline) to include `@mozilla/readability`, `jsdom`, and `sanitize-html`; updated unit test spec to cover sanitization and Readability fallback.
- Added Resend delivery risk and Readability fallback risk to the build plan.

**Testing Done.** No implementation yet; spec and plan review only.

**Next Steps.** Begin T1 on confirmation.

**Notes.** Single-vendor (Supabase for auth + DB) simplifies RLS: `auth.uid()` works natively, no JWT bridging. Owner confirmed the stack.

---

## 2026-12-01 · Spec and design for signed-in reading loop

**Goal.** Capture the first hosted checkpoint as a Kiro spec and propose the technical design and build tasks.

**Changes Made.**
- Created `.kiro/specs/01-signed-in-reading-loop/requirements.md` — 6 requirement groups (auth, subscription, queue, cross-device, errors, non-functional) and 6 acceptance scenarios mapped to PRD §8/§9.
- Created `.kiro/specs/01-signed-in-reading-loop/design.md` — stack choices (Next.js App Router, Clerk, Supabase Postgres, Vercel), data model, API surface, feed-fetch safety design, UI structure, and ownership enforcement approach.
- Created `.kiro/specs/01-signed-in-reading-loop/tasks.md` — 6 sequential tasks (T1 scaffold+auth → T2 DB → T3 feed fetch → T4 API → T5 UI → T6 deploy+walkthrough), each with explicit acceptance criteria and regression checks.
- Created `docs/plans/2026-12-01_reading-loop-build.md` — build plan linking to the spec, recording stack decisions and risks.

**Testing Done.** No implementation yet; spec review only.

**Next Steps.** Owner reviews spec. Begin T1 (project scaffold and auth) on approval.

**Notes.** Deferred to spec 02: private Markdown notes (the PRD §9 "first addition to that loop"). Deferred further: website feed discovery, OPML. Stack choices (Clerk, Supabase, Vercel, Next.js) are recorded in design.md with rationale; owner should flag any objection before T1 begins.

---

## 2026-11-30 · Kiro handoff and scope review

**Goal.** Give Kiro the project's working conventions and define a credible first demo.

**Changes Made.** Added workspace steering, revised the PRD handoff and clarified the quiet reader's cross-device journey in the product context. The owner confirmed cross-device sign-in is essential and private Markdown notes are the first feature after the reading loop.

**Testing Done.** Reviewed both drafts, the machine and workspace guidance, Kiro's steering and spec documentation, and the official contest deadline. Checked local guidance paths and the PRD handoff. This workspace contained only drafts at intake and had no Git metadata or runnable app.

**Next Steps.** Start the signed-in reader requirements in Kiro. Confirm the proposed refresh and chronology rules during requirements review and choose the auth provider during design.

**Notes.** The planning artifacts were prepared in Codex. Record Kiro's actual contributions during the build. Website discovery and OPML remain in P0, with a scope decision due if they threaten submission.
