# Readdo

**A reader that does what you want.**

RSS never died. What disappeared in 2013 was a dependable, user-controlled place to read it: one chronological queue of the sources you chose, read/unread state that follows you between devices, and an unread count that can reach zero. Readdo brings that experience back for today's independent web (blogs, public Substack feeds, podcast feeds). You choose your sources, read them in time order, keep private notes, and when the queue is empty Readdo says "You're all caught up." and stops. It has no recommendations, ranking, ads or engagement tricks.

Live app: **https://www.readdo.app**

Built for Kiroween 2026, Resurrection category.

## Features

Live on www.readdo.app:

- **Email sign-in, no password.** Supabase Auth sends a magic link. Signing in on another device restores the same sources, read state and notes.
- **Add a source by feed URL, website or bare domain.** Readdo reads the page's advertised RSS or Atom link (preferring the whole-site feed over category or comments feeds), then tries common feed paths. Public Substack and podcast feeds work; episodes appear as items, with no player. A new source loads its ten most recent items. Bad feeds give a specific message and leave other sources alone.
- **One chronological queue.** Unread items from every source, newest first by default or oldest first (remembered per device), under day headings. There is no ranking or inserted content.
- **Classic reader layout.** A left source list with unread counts on desktop; Unread, Read and Sources tabs on phones. Long feed titles are shortened when the prefix matches the site's own name ("Jalopnik - Obsessed with…" shows as "Jalopnik").
- **Reading view.** Title, source, date, author and the original link, with article text extracted by Readability and sanitized at ingest. Previous, Next, a read checkbox, "Mark read and next" and View original sit in one toolbar.
- **Keyboard.** `j` / `k` next and previous, `o` open, `m` read or unread, `n` mark read and open the next unread, `v` original, `u` back, `r` refresh, `?` help. Controls show their key as a tooltip. Keys never fire while typing.
- **Explicit read state.** Tick items read from the list, mark all as read after a confirmation with the count, or mark read and move on. Opening an item never marks it read. The checkbox updates at once and reverts with a message if the request fails.
- **Caught-up state.** When the last unread item is marked read, the queue shows "You're all caught up." and a Check for new posts button, and nothing else.
- **Refresh on request.** All sources or one. New items are added; read state and notes stay. A failing source keeps its items, shows the reason and is flagged in the source list. No background polling.
- **Private Markdown notes.** One note per item, stored exactly as typed (up to 20,000 characters), rendered with a locked-down Markdown renderer. The Read and Notes lists keep them reachable. Leaving an item with an unsaved note asks first.
- **Import and export.** OPML import (up to 50 new feeds per file, one result per feed, re-importing changes nothing), OPML export of sources, a JSON export of everything, and a Markdown export of notes.
- **Safe removal.** Removing a source that has notes says how many notes will be deleted and asks first.
- **Installable.** Web app manifest and original icons, so Readdo can be added to a phone home screen.

## How it works

- **Next.js 16 App Router** (React 19, TypeScript, Tailwind CSS 4). Pages are server components that read the signed-in user's data on the server. Route handlers under `app/api/` handle writes.
- **Supabase.** Auth uses magic links, delivered through Resend SMTP. Postgres stores sources (the `subscriptions` table), entries, read states and notes, with row-level security on every table.
- **Vercel** hosts the app. The production build runs a migration check before `next build` (see the migration gate below).
- **Feed pipeline** (`lib/feed/`). The server fetches feeds, discovered links and OPML entries under one safe fetch policy and parses them with `fast-xml-parser` (entity processing off). Article text goes through `@mozilla/readability` on `jsdom`, then `sanitize-html` with an allowlist. Entries are stored with a stable de-duplication key, so inserting an entry that already exists is ignored and cannot reset its read state.

## Security notes

Feeds, feed HTML, URLs, OPML files and note text are all treated as untrusted.

- **Server-side fetch policy** (`lib/feed/fetch.ts`). Only HTTP and HTTPS are allowed. IP literals and DNS results (via `dns.lookup`, the resolver `fetch` uses) are refused if they point to loopback, RFC 1918 private ranges, link-local and cloud metadata (169.254.0.0/16), carrier-grade NAT, multicast or reserved ranges. The same applies to their IPv6 equivalents, including IPv4-mapped addresses. Redirects are followed by hand, at most five, and every hop is checked before it is fetched. A request has a 10-second limit that includes the body download, and responses over 5 MB are rejected. Website discovery and OPML import use the same policy for every URL they try.
- **Sanitized feed HTML** (`lib/feed/extract.ts`). Article HTML is cleaned against a tag and attribute allowlist. Links and images must be http or https. Scripts, event handlers and `data:` URIs are removed.
- **Safe Markdown** (`lib/markdown.ts`). Notes are rendered by `markdown-it` with raw HTML off and images off. Only `http:`, `https:` and `mailto:` become links, and links get `rel="noopener noreferrer nofollow"`.
- **Safe OPML** (`lib/opml.ts`). Files over 1 MB, or containing a DOCTYPE or entity declaration, are rejected; only http(s) feed URLs are imported.
- **Ownership in the database and the routes.** Every table has row-level security with `user_id = auth.uid()`, plus explicit grants: `authenticated` gets only the row privileges the app uses, and `anon` gets nothing. Route handlers take the user from the verified session (`supabase.auth.getUser()`), never from the request body, and filter by that user on top of RLS. They return 401 without a session and 404 for another user's data.
- **Migration gate** (`scripts/check-migrations.mjs`). A Vercel production build fails if the cloud database is behind the migrations in the repo, so code that needs a new column can't go live first. A failed build leaves the current deployment serving. Preview builds only warn, and local builds skip the check.

Known limits: the window between Readdo's DNS check and `fetch`'s own lookup (DNS rebinding) is not closed. The `read_states` insert policy checks the user but not that the entry belongs to them; routes filter entry ids to the caller's own first, and a tightening migration is planned.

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

291 tests at submission, aimed at the failure modes that are easy to reintroduce: ownership, unsafe input and data loss.

- `fetch`, `discover`: blocked destinations (IP literals, private ranges, IPv6 and IPv4-mapped forms, non-HTTP schemes, unsafe redirect hops and discovered links), size and time limits, whole-site feed preference.
- `parse-extract`, `markdown`: feed parsing and HTML sanitizing; 36 hostile Markdown inputs.
- `opml`, `opml-api`, `opml-fetch-policy`: DOCTYPE and entity rejection, unsafe URLs skipped, repeat import fetches nothing, private hosts refused, size limits, export escaping.
- `api-auth-and-db`, `notes-api`, `read-all-api`, `export`, `proxy`: session checks (401), note ownership and limits, a Markdown export that hostile titles cannot break, manifest and icons public while app pages redirect.
- `subscribe`, `source-title`, `reading-flow`: one canonical URL per feed, safe title shortening, shortcuts ignored while typing or in dialogs, read state reverts on a failed request, unsaved notes confirmed before navigation.
- `migration-check`, `kiro-guard`: the deploy gate and the Kiro guard hook.

**Local database tests** (`db-ownership`, `refresh-db`, `read-all-db`, `export-db`, `reading-flow-db`) sign in two throwaway users against the local Docker stack. They check that one user can't read, change, mark, export or navigate to the other's data, that refresh keeps read state and notes, and that export pages past 1,000 rows. They are skipped unless `READDO_TEST_SUPABASE_URL`, `READDO_TEST_PUBLISHABLE_KEY` and `READDO_TEST_SERVICE_ROLE_KEY` are set for the test process (values from `supabase status -o env`, set on the child process only). They refuse any host other than `127.0.0.1` or `localhost` and delete their users afterwards.

## Project layout

```
app/
  (app)/            signed-in pages: queue, entries/[id], read, subscriptions (Sources), subscriptions/[id]
  api/              route handlers: subscriptions, entries, read state, notes, refresh, opml, export
  auth/callback/    magic-link callback
  login/            sign-in page
components/         UI components (app shell, entry list, entry toolbar, note editor, ...)
lib/
  feed/             fetch (safe fetch policy), parse, extract, ingest, subscribe, discover, refresh
  supabase/         server and browser clients; types.ts is generated, never hand-edited
  db.ts             typed queries
  markdown.ts       safe note renderer
  opml.ts, export.ts
supabase/
  migrations/       numbered SQL migrations (schema, grants, RLS)
  config.toml       local stack configuration
scripts/            migration gate run before `next build`; Kiro hook scripts
tests/              vitest suite
docs/
  drafts/           PRD and product context
  plans/            dated plans, one per piece of work
  reviews/          review documents
  submission/       Devpost draft
.kiro/
  specs/            Kiro specs: requirements, design, tasks
  steering/         Kiro steering files
  hooks/            Kiro agent hooks (guard, related tests, migration reminder)
  agents/           readdo-reviewer, a read-only review agent
  settings/         workspace MCP config (Playwright)
WORKLOG.md          dated record of goals, changes, testing and retros
```

## How Kiro was used

Readdo was built with Kiro, and the `.kiro/` directory is committed at the repository root. The approach in one line: **make project structure the foundation of the process.** A written brief, specs, steering, hooks and independent review kept a fast, multi-agent build aligned with the owner's decisions and kept production in the owner's hands. This was the owner's first substantial Kiro project.

- **A real brief first.** `docs/drafts/` holds the PRD and product context: what Readdo is, why it matters, what it must never become, and a judge walkthrough. Everything downstream measured itself against them.
- **Specs as checkpoints** (`.kiro/specs/`), requirements first, each task ending in something a reader can do or a risk checked:
  - `01-signed-in-reading-loop`: sign-in, sources, queue, read state across devices.
  - `02-private-notes`: open product decisions written down with options before design.
  - `03-complete-p0`: refresh, discovery, OPML, queue controls, installable app, run as six parallel sub-agents with fixed file ownership. Reviewing the earlier specs against the PRD is how the missing refresh requirement was found.
  - `04-reading-polish`: keyboard reading, data export and the redesign, started only after P0 was verified on the hosted app.
- **Steering** (`.kiro/steering/`):
  - `readdo.md` (always): working rules, plans and worklog, dependency pinning, where tests go, ask before destructive or external actions.
  - `database.md` (always): CLI migrations on a local stack, RLS and explicit grants with every table, production pushes only after the owner reads the dry run.
  - `feed-fetching.md` and `ui-accessibility.md` (file-matched): the fetch policy, the accessibility rules and the owner's visual direction, loaded only when matching files are edited.
  - `pre-submission.md` (manual, `/pre-submission`): the release checklist.
- **Hooks** (`.kiro/hooks/`):
  - `guard.json` runs before every agent tool call and blocks edits to generated types, credential-file access, database resets and production pushes without `--dry-run` (`scripts/kiro-hooks/guard.mjs`, tested in `tests/kiro-guard.test.ts`). It blocked the agent's own commands twice in its first hour.
  - `related-tests.json` runs the tests that import a feed or API file after the agent saves it.
  - `migration-saved.json` restates the migration rules when the agent saves a migration.
- **Review agent.** `.kiro/agents/readdo-reviewer.md` is read-only. Before deploy, reviews found signed-out API calls redirected to the login page, one feed addable twice, unread items lost past 1,000 rows, controls below the 40 px tap target, and shortcuts that could discard an unsaved note (`docs/reviews/`, `docs/plans/`).
- **MCP** (`.kiro/settings/mcp.json`). Playwright measured the hosted app at phone and desktop widths and ran the keyboard pass. Mobbin, installed as a Kiro Power, supplied layout references for the redesign.
- **Plans and worklog.** `docs/plans/` holds one dated plan per piece of work with decisions, verification and status; `WORKLOG.md` records each session, with a retro when something went wrong.

Long sessions held up without noticeable degradation. Sub-agents and the reviewer ran in fresh contexts and reported back briefly, steering loaded only when its files were in play, Kiro compacts long sessions, and decisions lived in specs, plans and the worklog rather than only in the conversation.

Kiro limits we hit: file-save hooks fire only on the agent's own edits, new manual hooks don't exist in Kiro IDE 1.x (hence the manual steering file), and the guard matches command text, so it also blocks harmless mentions of protected phrases.

## License

[MIT](./LICENSE) © Chris Hadley ([@chris-unlock](https://github.com/chris-unlock))
