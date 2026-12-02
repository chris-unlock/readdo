# Plan: Signed-In Reading Loop Build

**Date:** 2026-12-01  
**Spec:** `.kiro/specs/01-signed-in-reading-loop/`  
**Deadline:** December 4, 2026, 2:00 PM Pacific

---

## Goal

Deliver the first hosted checkpoint from PRD §9: sign in, add feeds, read entries, mark done, cross-device state restoration.

## Scope

Exactly what the spec says. No notes, no OPML, no discovery, no social.

## Stack decided

| Concern | Choice | Rationale |
|---|---|---|
| Framework | Next.js 14 App Router | Server components keep data server-side; Vercel zero-config deploy |
| Auth | Supabase Auth + Resend (magic link / OTP) | Single-vendor with DB; owner has extensive experience; judge self-serves with just email |
| Database | Supabase Postgres (same project as auth) | RLS uses `auth.uid()` natively — no JWT bridging; TypeScript types from schema |
| Feed content | Full entry in `raw_content` JSONB + Readability-extracted `content_readable` | Real reading experience; Readability extracts clean prose; sanitize-html on allowlist |
| Feed parsing | fast-xml-parser + @mozilla/readability + jsdom + sanitize-html | Server-side only; Readability = Firefox Reader Mode quality |
| Hosting | Vercel | Matches Next.js; free hobby tier sufficient |

## Task sequence

T1 Scaffold + auth → T2 DB schema → T3 Feed fetch utility → T4 API routes → T5 Reading UI → T6 Deploy + judge walkthrough

Each task ends with a verifiable checkpoint. T6 is the submission-ready hosted demo.

## Decisions recorded

- Auth-on-open is **not** auto-mark-read (explicit user action only, per PRD §4)
- Full feed entry stored in `raw_content` JSONB; `content_readable` holds Readability-extracted, sanitize-html-cleaned HTML
- Reading view renders `content_readable`; falls back to "View original" link if null/short
- Entry batch on subscribe: 10 most recent
- Ordering: `published_at ASC`, tie-break `entry_key ASC`
- Supabase Auth session provides `auth.uid()` directly to RLS — no JWT bridging step
- RLS is a second layer, not the only one — app-layer `getUser()` checks first

## Risks

| Risk | Mitigation |
|---|---|
| Resend/Supabase email delivery for judge | Test OTP flow with a fresh email pre-submission; include sign-in instructions for judge |
| Feed parsing edge cases (malformed dates, empty guid) | Unit tests in T3 cover these explicitly |
| Private IP bypass via DNS rebinding | DNS resolution checked after every redirect at fetch time |
| Readability extracts nothing for link-only feeds | Fallback to sanitized raw HTML then to "View original" link |
| Running out of time before T5 | T4 API routes are testable without UI; partial completion still delivers a hosted API |

## Verification plan

- Automated: T2 ownership test, T3 feed fetch unit tests, T1 auth 401 test
- Manual: full PRD §9 judge walkthrough in a fresh browser from the hosted URL

## Remaining work after this spec

- Spec 02: private Markdown notes
- Then: website feed discovery, OPML, source-specific browse, keyboard/accessibility pass
- Submission materials (video, Devpost write-up, public repo)

## Status

**Closed 2026-12-01.** T1–T6 complete; hosted at www.readdo.app; judge scenarios A1–A6 passed.

Deviations from the plan above:
- Next.js 16 (not 14); `cacheComponents` disabled.
- `jsdom` pinned to 26.1.0 because jsdom 31 fails on Vercel.
- `lib/feed/fetch.ts` rewritten to close an IP-literal gap and validate redirect hops.
- Regression tests live in `tests/` (vitest). A DB-level two-user ownership test is still open; A6 was verified manually.

Remaining work is listed in `WORKLOG.md` (Next Steps).
