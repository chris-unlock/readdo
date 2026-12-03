# Readdo

**A reader that does what you want.**

RSS never died. What disappeared in 2013 was a dependable, user-controlled place to read it: one chronological queue of the sources you chose, read/unread state that follows you between devices, and an unread count that can reach zero. Readdo brings that experience back for today's independent web (blogs, public Substack feeds, podcast feeds). You subscribe to sources, read them in time order, keep private notes, and when the queue is empty Readdo says "You're all caught up." and stops. It has no recommendations, ranking, ads or engagement tricks.

Live app: **https://www.readdo.app**

Built for Kiroween 2026, Resurrection category.

## Features

Live on www.readdo.app:

- **Email sign-in, no password.** Supabase Auth sends a magic link. Signing in on another device restores the same subscriptions, read state and notes.
- **Subscribe by feed URL.** RSS and Atom feeds, including public Substack and podcast feeds (episodes appear as entries; there is no player). A new subscription loads the ten most recent entries. Unreachable, oversized or malformed feeds give a specific message and leave other subscriptions alone.
- **One chronological queue.** Unread entries from every source, ordered by publication time (oldest first) with a stable tie-break. There is no ranking or inserted content.
- **Source pages.** Browse one subscription's entries on its own page.
- **Reading view.** Each entry shows its title, source, date, author and a link to the original. The article text is extracted with Readability and sanitized at ingest. If the feed has too little text, the page offers the original link instead.
- **Explicit read and unread.** Mark an entry read from the queue without opening it, and mark it unread again. Opening an entry never marks it read.
- **Caught-up state.** When the last unread entry is marked read, the queue shows "You're all caught up." with two quiet links (Read entries, Browse subscriptions) and nothing else.
- **Private Markdown notes.** One note per entry, stored exactly as typed (up to 20,000 characters), rendered with a locked-down Markdown renderer. Notes are private, and marking an entry read or unread doesn't change them.
- **Read page.** "All read" (most recently read first) and "With notes" filters, so read entries and notes stay reachable after the queue is finished.
- **Safe unsubscribe.** Unsubscribing from a source that has notes asks first and says how many notes will be deleted.

> **Pending spec 03: confirm before submission.**
> These are being built now (`.kiro/specs/03-complete-p0/`). Move each item into the list above only after it passes the hosted walkthrough (tasks.md, T8 P1–P8).
>
> - **Refresh.** Refresh all sources (queue header, caught-up screen, subscriptions page) or one source (source page). Refresh adds new entries only; read state and notes stay. Fetching happens only on subscribe and on explicit refresh, with no background polling.
> - **Failed sources.** A source whose last refresh failed keeps its entries, shows the reason on the subscriptions page and its source page, and the queue shows one quiet notice linking to it.
> - **Website discovery.** The add field accepts a website URL or bare domain. Readdo reads the page's advertised RSS/Atom link, then tries common feed paths on the same origin.
> - **OPML import and export.** Export subscriptions as OPML 2.0. Import up to 50 new feeds per file with one result line per feed. Re-importing the same file reports every feed as already subscribed and changes nothing.
> - **Mark all read.** On the queue or a source page, with a confirmation that states the count. Those entries stay reachable on the Read page.
> - **Sort order.** Newest first (new default) or oldest first, remembered per device. *If this ships, update "oldest first" in the queue bullet above.*
> - **Installable web app.** Manifest and original icons, so Readdo can be added to a phone home screen and opened standalone.
> - **Keyboard and mobile pass** over the new controls (REQ-A11Y-1, REQ-A11Y-2).

## How it works

- **Next.js 16 App Router** (React 19, TypeScript, Tailwind CSS 4). Pages are server components that read the signed-in user's data on the server. Route handlers under `app/api/` handle writes.
- **Supabase.** Auth uses magic links, delivered through Resend SMTP. Postgres stores subscriptions, entries, read states and notes, with row-level security on every table.
- **Vercel** hosts the app. The production build runs a migration check before `next build` (see the migration gate below).
- **Feed pipeline** (`lib/feed/`). The server fetches the feed under a safe fetch policy and parses it with `fast-xml-parser` (entity processing off). Article text goes through `@mozilla/readability` on `jsdom`, then `sanitize-html` with an allowlist. Entries are stored with a stable de-duplication key, so inserting an entry that already exists is ignored and cannot reset its read state.

## Security notes

Feeds, feed HTML, URLs and note text are all treated as untrusted.

- **Server-side fetch policy** (`lib/feed/fetch.ts`). Only HTTP and HTTPS are allowed. IP literals and DNS results (via `dns.lookup`, the resolver `fetch` uses) are refused if they point to loopback, RFC 1918 private ranges, link-local and cloud metadata (169.254.0.0/16), carrier-grade NAT, multicast or reserved ranges. The same applies to their IPv6 equivalents, including IPv4-mapped addresses. Redirects are followed by hand, at most five, and every hop is checked before it is fetched. A request has a 10-second limit that includes the body download, and responses over 5 MB are rejected.
- **Sanitized feed HTML** (`lib/feed/extract.ts`). Article HTML is cleaned against a tag and attribute allowlist. Links and images must be http or https. Scripts, event handlers and `data:` URIs are removed.
- **Safe Markdown** (`lib/markdown.ts`). Notes are rendered by `markdown-it` with raw HTML off and images off. Only `http:`, `https:` and `mailto:` become links, and links get `rel="noopener noreferrer nofollow"`. The output is safe by construction instead of being cleaned afterwards.
- **Ownership in the database and the routes.** Every table has row-level security with `user_id = auth.uid()`, plus explicit grants: `authenticated` gets only the row privileges the app uses, and `anon` gets nothing. Route handlers take the user from the verified session (`supabase.auth.getUser()`), never from the request body. They return 401 without a session and 404 for another user's entries. A note can only be attached to the caller's own entry.
- **Migration gate** (`scripts/check-migrations.mjs`). A Vercel production build fails if the cloud database is behind the migrations in the repo, so code that needs a new column can't go live first. A failed build leaves the current deployment serving. Preview builds only warn, and local builds skip the check. The check calls a public `schema_version()` function (migration 0004) with the publishable key.

Known limits: the window between Readdo's DNS check and `fetch`'s own lookup (DNS rebinding) is not closed. The `read_states` insert policy checks the user but not that the entry belongs to them. This exposes no data, and a tightening migration is planned.

## Local setup

Requirements: Node 22.22.2 or newer, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```powershell
npm install
npm run db:start     # local Supabase stack in Docker (project id "readdo")
npm run db:migrate   # apply supabase/migrations/ to the local database, keeps data
npm run db:types     # regenerate lib/supabase/types.ts after any schema change
```

Copy `.env.example` to `.env.local` and fill in the local API URL (`http://127.0.0.1:54321`) and publishable key shown by `npm run db:status`. Then:

```powershell
npm run dev          # http://localhost:3000
```

Locally, sign-in emails go to the stack's email testing server at http://127.0.0.1:54324, not to a real inbox.

`supabase db reset` wipes local data. Schema changes are new numbered files in `supabase/migrations/`. Never edit a migration that has already been applied to the hosted project.

## Tests

```powershell
npm test             # vitest
npm run lint
npx tsc --noEmit
```

The default suite (111 tests at the end of spec 02) targets the failure modes that are easy to reintroduce:

- `tests/fetch.test.ts`: blocked destinations (IP literals, private ranges, IPv6 and IPv4-mapped forms, non-HTTP schemes, unsafe redirect hops), size and time limits.
- `tests/parse-extract.test.ts`: feed parsing edge cases and HTML sanitizing.
- `tests/api-auth-and-db.test.ts`: API routes reject requests without a session; duplicate entries are ignored and don't overwrite existing ones.
- `tests/notes-api.test.ts`: note ownership (404 and no write for another user's entry), exact-body storage, length and null-character limits.
- `tests/markdown.test.ts`: 36 hostile inputs (script tags, event handlers, `javascript:`/`data:`/`vbscript:` links, image trackers and others) checked against the same invariants.
- `tests/migration-check.test.ts`: version comparison and each failure message of the migration gate.

Mutation checks confirmed that the ownership and renderer tests fail when those protections are removed.

**Local database tests.** `tests/db-ownership.test.ts` (7 tests) signs in two throwaway users against the local Docker stack. It checks that the second user can't read, change or attach notes to the first user's data. It is skipped unless `READDO_TEST_SUPABASE_URL`, `READDO_TEST_PUBLISHABLE_KEY` and `READDO_TEST_SERVICE_ROLE_KEY` are set for the test process (values from `supabase status -o env`). It refuses to run against any host other than `127.0.0.1` or `localhost`, and it deletes its users afterwards.

> **Pending spec 03: confirm before submission.** New test files: `discover`, `opml`, `opml-api`, `opml-fetch-policy`, `read-all-api`, `proxy`, and the local database tests `refresh-db` and `read-all-db`. Update the suite count from the final `npm test` run recorded in WORKLOG.md.

## Project layout

```
app/
  (app)/            signed-in pages: queue, entries/[id], read, subscriptions, subscriptions/[id]
  api/              route handlers: subscriptions, entries, read state, notes
  auth/callback/    magic-link callback
  login/            sign-in page
components/         UI components (entry list and card, note editor, add-feed form, ...)
lib/
  feed/             fetch (safe fetch policy), parse, extract, ingest, subscribe, discover
  supabase/         server and browser clients; types.ts is generated, never hand-edited
  db.ts             typed queries
  markdown.ts       safe note renderer
supabase/
  migrations/       numbered SQL migrations (schema, grants, RLS)
  config.toml       local stack configuration
scripts/            migration gate run before `next build`
tests/              vitest suite
docs/
  drafts/           PRD and product context
  plans/            dated plans, one per piece of work
.kiro/
  specs/            Kiro specs: requirements, design, tasks
  steering/         Kiro steering files
WORKLOG.md          dated record of goals, changes, testing and retros
```

## How Kiro was used

Readdo was built with Kiro, and the `.kiro/` directory is committed at the repository root.

- **Specs, requirements first.** Each increment is a Kiro spec in `.kiro/specs/`:
  - `01-signed-in-reading-loop`: sign-in, subscribing, queue, read state, cross-device. Requirements were tied to the PRD's judge walkthrough, the design chose the stack and the fetch-safety approach, and the tasks run T1 to T6, each ending in a check.
  - `02-private-notes`: notes, the Read page, and unsubscribe protection. Open product decisions (D1–D5) were written down with options and a proposed default before design, and the owner chose each.
  - `03-complete-p0`: refresh, discovery, OPML, queue controls, installable app. Requirements, then tasks split into parallel tracks with fixed file ownership.
- **Steering** (`.kiro/steering/`, always included):
  - `readdo.md` sets the working rules. Read the PRD and product context first. Keep a dated plan and a worklog entry per piece of work. Pin new dependencies to an exact version at least seven days old. Spend automated tests on ownership, unsafe fetching and duplicate entries, and do a manual pass for reading comfort, keyboard and mobile. Ask before destructive or external actions.
  - `database.md` covers schema work. Changes go through Supabase CLI migrations on a local Docker stack, never SQL pasted into the dashboard. Every new table gets RLS and explicit grants in the same migration. `supabase db reset` needs permission. Production changes go through `supabase db push` only after the dry run has been read and the owner agrees, and always before the deploy that depends on them.
- **Plans and worklog.** `docs/plans/` holds one dated plan per spec, with decisions, risks and a closing status. `WORKLOG.md` records goal, changes, testing and next steps per session, plus a retro when something went wrong.
- **Hooks** (`.kiro/hooks/`).
  - `guard.json` runs before every agent tool call. It blocks edits to the generated `lib/supabase/types.ts`, access to `.env.local`, resetting the local database, and production pushes without `--dry-run` (`scripts/kiro-hooks/guard.mjs`, tested in `tests/kiro-guard.test.ts`). On its first run it blocked one of the agent's own commands.
  - `related-tests.json` runs the vitest files that import a feed or API file after the agent saves it.
  - `migration-saved.json` restates the RLS, grants and never-edit-an-applied-migration rules when the agent saves a migration.
- **File-matched and manual steering.** `feed-fetching.md` loads for fetch, OPML and refresh code; `ui-accessibility.md` loads for components and pages; `pre-submission.md` is a manual `/pre-submission` checklist.
- **Reviewer agent.** `.kiro/agents/readdo-reviewer.md` is a read-only reviewer that cannot write files. A review of the spec 03 diff found issues that were fixed before deploy (`docs/reviews/`).

## License

[MIT](./LICENSE) © Chris Hadley ([@chris-unlock](https://github.com/chris-unlock))
