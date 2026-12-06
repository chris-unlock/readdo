# Readdo worklog
## 2026-12-05 · Sign-in email that survives iPhone Mail (branch `login-email-code`)
**Goal.** Sign-in links sometimes failed on iPhones, likely because the Mail app or a scanner opened the one-time link first ([plan](docs/plans/2026-12-05_login-email-code.md)).
**Changes Made.** New email template (`supabase/templates/magic_link.html`) with two labelled options: a link, also shown as plain text, and the 6-digit code. The link opens `/auth/confirm`, which only spends the token when Sign in is pressed. The sign-in form takes the code after sending and has "Change address or send again". `/login?error=…` now shows a message. Callback and confirm failures log Supabase's error code only.
**Testing Done.** 281 tests (new `tests/auth-confirm.test.ts`), lint, production build. Full flow in a browser against the local stack and Mailpit, including a simulated scanner prefetch, link reuse and a wrong code.
**Next Steps.** Check production sign-in on an iPhone. Later: staging with its own Supabase project.
**Update.** Links now use `{{ .RedirectTo }}` so preview emails link to the preview (hosted Redirect URLs has `https://readdo-*-chris-unlock-projects.vercel.app`). Owner tested on the preview and merged to `main`. Going forward, branches are tested on previews, not production.
**Notes.** Do not `supabase config push`: `config.toml` holds local values. Use the scoop `supabase`, not `npx supabase`, which tries to download a second copy and hangs on its prompt.
---
## 2026-12-04 · MVP bugs from owner testing; submission tag moved
**Goal.** Fix issues the owner found testing production, then flag the result as the submission build.
**Changes Made.**
- Notes: "Formatting tips" beside the Note heading (type → result table, Ctrl+Enter to save); a single Enter is now a line break (`breaks: true`). The renderer was not broken; the test text was not valid Markdown and nothing said the field takes Markdown.
- "Keyboard shortcuts" button no longer shows "(?)".
- Wide-screen sidebar: sources indented under the Sources heading.
- Wordmark briefly linked to Sources, reverted (reading is the focus).
- Tag `submission-2026-12-04` moved from `5022ea0` to the end of this work.
**Testing Done.** `tsc`, eslint, 259 tests (new line-break test). Owner checked on production.
**Next Steps.** Later list in `docs/plans/2026-12-03_mvp-bugs.md`: account deletion (the reason for any profile page), preview sign-in behind Vercel Deployment Protection.
**Notes.** Preview sign-in failed, so the owner chose to fix on `main` for this bug thread.
---
## 2026-12-04 · Final branding (branch `branding`)
**Goal.** Tie the product together before submission: sign-in page copy, public About page, caught-up line, favicon and sharing metadata ([plan](docs/plans/2026-12-04_branding.md)).
**Changes Made.** Sign-in page with header bar, About link, headline and closing line (magic-link form unchanged). Public `/about` with the owner's text and a session-aware way back. "Go **do** something." with a checkmark on the caught-up screen. "About Readdo" in the account menu. Shared `Wordmark` and `PublicHeader`. Root title, description, Open Graph and Twitter tags, generated share image, "rd" icon. Proxy lets `/about` and the share image through.
**Testing Done.** 266 tests (new proxy cases), lint, production build. Public pages checked on a local production server at 1100 and 375 px.
**Next Steps.** Owner review, merge to `main`, check the signed-in screens on www.readdo.app.
**Notes.** The brief's eyebrow and tagline conflict with the UI steering's "no eyebrows, no taglines" rule; the owner's brief wins for the sign-in page. Generated images are regular weight because `next/og` only bundles Geist Regular.
---

## 2026-12-03 · Spec 02: private Markdown notes, live

**Goal.** PRD §9 "first addition to that loop": private Markdown notes that survive read/unread and other devices, a way back to read entries, and ownership enforced at the database.

**Changes Made.**
- Database workflow moved to the Supabase CLI and local Docker stack (`.kiro/steering/database.md`). Migrations: `0002_api_grants` (explicit grants; new projects no longer auto-grant), `0003_notes` (table, RLS, insert policy tied to the caller's own entries), `0004_schema_version`. Applied to production with `supabase db push`.
- Migration gate: Vercel production builds fail if the cloud database is behind the repo (`scripts/check-migrations.mjs`).
- Notes API `/api/entries/[id]/note` (GET/PUT/DELETE; 404 for entries that are not yours; body stored exactly as typed; 20,000-character limit counted like Postgres).
- Safe renderer `lib/markdown.ts` (`markdown-it` 15.0.3: no raw HTML, no images, http/https/mailto links only), loaded lazily in the browser.
- Note editor on the entry page (saved view with Edit/Delete; editor with Save/Cancel), `/read` page (all read, with notes), nav and caught-up links, unsubscribe warning when a source has notes.
- Removed the unused service-role key from `.env.example`.

**Testing Done.** 111 tests in the default suite (notes API, renderer with 36 hostile inputs, migration gate). Local database ownership test, 7 tests, passed against the Docker stack. Mutation checks confirmed the ownership and renderer tests fail when the protections are removed. Production: migration gate passed against the cloud database; owner confirmed the note flow on www.readdo.app.

**Next Steps.**
- Remaining P0 from PRD §9: website feed discovery, OPML import/export, keyboard and mobile pass, then submission rehearsal (video, Devpost write-up, README).
- Optional: confirm local sign-in after the `config.toml` change (`supabase start`, restart `npm run dev`).

**Notes.** No Supabase testing on preview branches (owner decision); previews only build. Production is the integration environment. The `supabase link` step writes cloud service versions into `supabase/.temp`, which break `supabase start`; delete the `*-version` files there if that happens.

**Retro.**
1. A test variable leaked into a shared terminal (`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1`) and broke the owner's dev server. Set temporary variables on a child process only, never in the shared shell.
2. Local-stack work cost more time than it saved this close to the deadline: a "one-line" config change needed a restart that hit two unrelated failures. Stop and check with the owner after the first unexpected failure.
3. Testing scope was trimmed mid-spec at the owner's request. Default to ownership, unsafe input and data loss only.

---

## 2026-12-01 · Signed-in reading loop: build, deploy to www.readdo.app, harden

**Goal.** Deliver the PRD §9 first hosted checkpoint (spec 01, T1–T6): sign in, add feeds, read, mark done, restore state on a second device.

**Changes Made.**
- Resumed from the Kiro CLI build. T1–T5 code was present; fixed a root-page redirect loop, a stray line at the top of `lib/supabase/types.ts`, and lint errors (`any` in catch blocks, unescaped apostrophe, unused prop).
- Added MIT `LICENSE` (Chris Hadley), `.gitattributes`, `supabase/.temp/` in `.gitignore`. Public repo `chris-unlock/readdo`, `.kiro/` committed.
- Deployed to Vercel with Supabase Auth (Resend SMTP). Supabase publishable key is read through `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Turned off `cacheComponents` / `partialPrefetching`: the scaffold enabled them and the build failed prerendering `/` because every page reads the session cookie.
- Pinned `jsdom` 26.1.0 (+ `@types/jsdom` 21.1.7). jsdom 31 returned HTTP 500 on Vercel (ERR_REQUIRE_ESM via `@exodus/bytes`). `sanitize-html` stays at 2.18.2 (patched for XSS advisories); Next bundles it, so its ESM `htmlparser2` is fine.
- Rewrote `lib/feed/fetch.ts`: IP-literal and private-range blocking (v4, v6, v4-mapped), `dns.lookup` for names, manual redirects with per-hop validation (max 5), timeout covers body download, friendly network errors.
- Added vitest 5.1.1 (and `@types/node` 22.20.6, required by its peer range) with 33 regression tests: fetch safety, parsing and sanitizing, API 401s, duplicate-entry upsert options.

**Testing Done.** `npm test` 33/33, eslint, `tsc`, `next build` (Node 26.14.0) all clean. `npm audit --omit=dev` 0 vulnerabilities. Owner ran judge scenarios A1–A6 on the hosted app; all passed.

**Next Steps.**
- Spec 02: private Markdown notes, then website feed discovery, OPML, source browsing, keyboard/accessibility pass.
- Rename `middleware.ts` to `proxy.ts` (Next 16 deprecation warning).
- Add a DB-level ownership test (two users against a Supabase project). Needs service-role credentials; A6 was verified manually only.
- Dev-only audit findings (`cross-spawn`, `@tailwindcss/typography` via `postcss-selector-parser`) are unfixed; revisit with version-age checks.
- Redirect-hop validation in `fetch.ts` is covered by a mocked test only; DNS rebinding between our lookup and `fetch`'s own lookup is not closed.

**Notes.** The original `checkHostSafe` used `dns.resolve4`, which throws ENOTFOUND for IP literals and was swallowed, so `http://169.254.169.254/` was not blocked. The spec's A4 check passed only because Vercel could not reach the target.

**Retro.** (1) Local builds passed while Vercel returned 500: a dependency that loads fine locally can fail in Vercel's traced function bundle. After bumping a major version of anything Node-native or ESM-only, deploy a preview and exercise the route before relying on the local build. (2) A "blocked address" test must use an IP literal, not just a hostname; the first version of the guard only looked at DNS results.

---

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
