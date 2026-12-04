# Readdo: Devpost submission draft

**Status:** Draft for owner review. Recheck the live rules at https://kiroween.devpost.com/rules before submitting. Deadline: Friday, December 4, 2026, 2:00 PM Pacific. Submission build: tag `submission-2026-12-04`.

- **Project name:** Readdo
- **Tagline:** A reader that does what you want.
- **Category:** Resurrection
- **Live app:** https://www.readdo.app
- **Repository:** https://github.com/chris-unlock/readdo (MIT, `.kiro/` committed at the root)
- **Video:** _YouTube URL, public, under three minutes_
- **Built with:** Kiro, Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (Auth, Postgres), Resend, Vercel, fast-xml-parser, Mozilla Readability, jsdom, sanitize-html, markdown-it, Vitest, Playwright MCP, Mobbin MCP

---

## Inspiration

RSS is still everywhere. Blogs, public Substack newsletters and podcasts all publish feeds. The thing that died in 2013 was a popular, dependable place to read them: a list of sources you picked, shown in time order, with read and unread state that followed you from laptop to phone, and an unread count that could reach zero.

Most of what replaced it decides what you see and has no end. We wanted to bring back the older experience with today's tools. You follow the writers you chose, read in chronological order, keep notes on what mattered, and stop when you're done. The defining moment is a single line of text: "You're all caught up." After that Readdo shows nothing else.

## What it does

Live on https://www.readdo.app:

- **Sign in with your email.** Readdo sends a magic link and needs no password. Your sources, read state and notes are the same on every device you sign in from.
- **Add a source by feed URL or website.** Paste a feed, a site's address or just a domain. Readdo finds the site's advertised RSS or Atom feed (preferring the whole-site feed over category or comments feeds) or tries common feed paths. Public Substack newsletters and podcast feeds work too; episodes appear as items, with no player. A bad or unreachable feed gives a specific message and doesn't affect your other sources.
- **Read one chronological queue.** Unread items from all your sources, newest first by default or oldest first, remembered on each device, grouped under day headings. Readdo doesn't rank, recommend or insert anything.
- **Browse by source** from a classic left-hand source list with unread counts, or on phones from the Sources tab.
- **Read the item** with its source, date, author and a link to the original. The article text is extracted and sanitized. When a feed carries too little text, Readdo points you to the original.
- **Work through it from the keyboard.** `j` / `k` move between items, `o` opens, `m` marks read or unread, `n` marks read and opens the next unread, `v` opens the original, `r` refreshes, `?` lists the keys. Each control shows its key as a tooltip.
- **Mark read your way.** Tick an item read from the list without opening it, mark everything read after a confirmation that states the count, or use "Mark read and next" while reading. Opening an item never marks it read.
- **Finish.** When the last item is marked read, the queue says "You're all caught up." with one button to check for new posts, and nothing else.
- **Refresh when you choose.** Refresh all sources or one. New items are added; read state and notes are untouched. A source that fails keeps its items and shows the reason. Readdo doesn't poll in the background.
- **Keep private Markdown notes** on any item. Notes are stored exactly as typed, stay with the item whether it's read or unread, and are visible only to you. The Read and Notes lists bring them back.
- **Take your data with you.** Import an OPML file from another reader (up to 50 new feeds per file, with a result for each; re-importing changes nothing). Export your sources as OPML, everything as JSON, or your notes as Markdown.
- **Remove a source safely.** If a source has notes, Readdo says how many will be deleted and asks first.
- **Add it to your home screen.** Readdo installs on a phone with its own name and original icon.

## How we built it

- **Next.js 16 App Router.** Server components read the signed-in user's data on the server, and route handlers handle writes. The app is hosted on Vercel.
- **Supabase Auth and Postgres.** Magic-link email goes out through Resend. Every table has row-level security keyed on `auth.uid()` and explicit grants. Signed-out clients get no table access, and routes filter by the caller's id on top of RLS.
- **Feed pipeline.** Feeds, discovered links and OPML entries are all fetched server-side under one policy: HTTP(S) only, private and internal addresses refused after DNS resolution, every redirect hop re-checked, a 10-second limit including the body, and a 5 MB cap. XML is parsed with entity processing off. Article text is extracted with Mozilla Readability and cleaned with sanitize-html against an allowlist. Entries carry a stable key, and a duplicate insert is ignored, so refresh and re-import can never reset read state.
- **Safe notes.** Notes are rendered with markdown-it with raw HTML and images turned off. Only http, https and mailto links are allowed.
- **Schema as migrations.** All schema changes are numbered Supabase CLI migrations, tested on a local Docker stack before `supabase db push` to production. A build-time migration gate fails a Vercel production build when the cloud database is behind the code.
- **Tests aimed at real risks.** 291 Vitest tests. They cover fetch safety (IP literals, redirects, discovered links), feed parsing and sanitizing, 36 hostile Markdown inputs, OPML entity tricks and unsafe URLs, API session checks, the proxy, the migration gate and the Kiro guard hook. Local database tests sign in two real users against the Docker stack and confirm one can't read, change, mark, export or navigate to the other's data, that refresh keeps read state and notes, and that export pages past 1,000 rows.

## How we used Kiro

**The short version: Kiro made project structure the foundation of the process, and that structure is why the project finished.** This was Chris's first substantial project in Kiro. It went from a product brief to a hosted app with every P0 requirement, plus a second round of polish, in a few days, without the scope creep and dead ends that fast agent-driven builds usually pick up.

**It started with a real brief.** Before any Kiro work, Chris wrote a PRD and a product-context note: what Readdo is, why it is worth building, what it must never become (no ranking, no engagement loops, a real finish line), and a judge walkthrough to prove it. Kiro's spec workflow turned that into something it could hold itself to.

**Specs became the checkpoints.** Each increment is a requirements-first Kiro spec in `.kiro/specs/`, and each task ends in something a reader can do or a risk that has been checked:

- `01-signed-in-reading-loop`: sign-in, sources, the queue, read state across devices. When Chris switched the auth provider mid-design, requirements, design and tasks were revised together before any code existed.
- `02-private-notes`: five open product questions were written down with options and a proposed default, and Chris chose each before design.
- `03-complete-p0`: reviewing the specs against the PRD showed that feed refresh had been deferred by spec 01 and never picked up. It became the first item of spec 03 instead of a surprise on demo day.
- `04-reading-polish`: keyboard reading, data export and a redesign, added only after P0 was verified on the hosted app.

The specs kept the work pointed at the PRD. Ideas that came up mid-build, such as saving arbitrary links or social features, went to a "later" list instead of into the code.

**Steering and hooks kept every session aligned.** Rules live in `.kiro/steering/`, and hooks enforce the ones that matter most:

- `readdo.md` (always on): read the PRD first, keep a dated plan and a worklog, pin new dependencies to a version at least seven days old, spend tests on ownership, unsafe input and data loss, and ask before anything destructive or external.
- `database.md` (always on): schema changes only as CLI migrations on a local stack, RLS and explicit grants with every new table, and production pushes only after Chris has read the dry run. Combined with the migration gate, code could never go live ahead of its database.
- `feed-fetching.md` and `ui-accessibility.md` load only when matching files are edited, so the fetch policy and the accessibility and visual rules are in front of the agent exactly when they apply. Chris's design direction (an updated throwback to classic readers, sans-serif, no AI design clichés) was written into the UI steering so later edits follow it.
- A `guard` hook runs before every agent tool call and blocks editing generated types, touching credential files, resetting the database, or pushing to production without a dry run. It blocked the agent's own commands twice in its first hour. Kiro's built-in permissions also refused to let the agent push to `main` or rewrite git history, so production stayed in Chris's hands throughout.
- Other hooks run the tests related to any feed or API file the agent saves, and restate the migration rules whenever a migration is saved.

**Independent review caught real bugs before users did.** A read-only `readdo-reviewer` agent, with a fixed checklist and a fresh context, reviewed changes before they shipped. On spec 03 it found that signed-out API calls were being redirected to the login page, that one feed could be added twice under two spellings, and that unread items were lost past 1,000 rows. On the redesign it found 13 issues, including buttons shrunk below the 40 px tap target and keyboard shortcuts that could discard an unsaved note.

**Parallel agents, with ownership.** Spec 03 ran as six sub-agents at once (refresh, discovery, OPML, queue controls, the installable app, documentation), each owning a fixed set of files, while the orchestrating agent integrated, ran the full checks and committed.

**MCP for verification and research.** The Playwright MCP measured the live site at phone and desktop widths and ran the keyboard check. It found undersized controls and page titles that an edit had left blank. The Mobbin MCP, installed as a Kiro Power, supplied layout references for the redesign.

**A written record across sessions.** `docs/plans/` and `WORKLOG.md` record goals, decisions, verification and retros. That let the work move from an early Kiro CLI build into the IDE without losing context. The retros changed later behaviour, for example "deploy a preview after a major dependency bump" after a library failed only on Vercel.

**Long sessions held up.** Much of this build ran in one long Kiro session, and it didn't noticeably degrade. Some of that is how the work was set up: sub-agents and the reviewer ran in fresh contexts and reported back briefly, steering loaded only when its files were in play, Kiro compacts long sessions, and decisions lived in specs, plans and the worklog rather than only in the conversation.

**Models.** Kiro's automatic model selection was competent from the start. Things moved noticeably faster after Chris switched to Claude Opus, the model he works with most.

**What we'd tell other teams.** Kiro's strength here was structure rather than any single feature: brief, specs, steering, hooks and review together kept a fast, multi-agent build aligned with decisions a person had made. With a more established workflow and more Kiro experience, we expect that to compound.

## Challenges we ran into

- **A production-only failure.** `jsdom` 31 worked locally but returned HTTP 500 on Vercel (`ERR_REQUIRE_ESM` from a transitive dependency). We pinned 26.1.0 and adopted the preview-first rule.
- **A fetch guard that looked right and wasn't.** The cloud metadata address `169.254.169.254` slipped through the first version of the guard because IP literals weren't checked directly. The acceptance check had passed for the wrong reason, so the fix came with tests built from IP literals.
- **Supabase defaults changed.** New projects no longer auto-grant table access, so the first fresh database returned permission errors until explicit grants were added, and the steering now requires them.
- **Sub-agents under load.** Several parallel agent runs were cancelled or failed partway, and one left a half-finished edit that broke the build. The orchestrating agent finished that track directly.
- **Tooling setup.** MCP configuration took some trial and error. File-save hooks fire only on the agent's own edits, and the guard hook matches command text, so it also blocked harmless commands that merely mentioned a protected phrase.
- **Time.** Testing was deliberately aimed at ownership, unsafe input and data loss, with reading comfort, keyboard and mobile checked on the hosted app.

## Accomplishments that we're proud of

- The finished state is real. When you're done, Readdo says so and stops.
- Every P0 requirement in the PRD is live and was walked through on the hosted app, except two refresh checks (real new posts arriving, and a source failing) that are covered by database tests because they depend on other sites.
- Ownership is enforced twice, by row-level security and by filters in every route and query, and two-user tests against a real database confirm it.
- Untrusted input is handled by construction: one fetch policy for every outbound request, allowlisted feed HTML, notes that can't contain raw HTML, OPML that can't expand entities.
- Your data is portable: OPML in and out, JSON of everything, Markdown of your notes.
- The repository shows how the app was built, with specs, steering, hooks, reviews, dated plans and a worklog that includes what went wrong.

## What we learned

- A strong brief is the highest-leverage input. Everything downstream, from specs to reviews, measured itself against it.
- Writing the product's values as testable requirements, such as "nothing replaces the finished queue" and "opening an item doesn't mark it read", kept them from eroding during the build.
- Steering pays off fastest when it records a lesson right after it's learned, as with explicit grants.
- A reviewer with a fresh context finds what the building agent misses. Make review a step, not an afterthought.
- A test that passes for the wrong reason is worse than no test. Check why a security test passes.

## What's next for Readdo

These are future plans, not built yet:

- **A source filter on the phone queue**, keeping one chronological list.
- **Save any URL**, starting with a paste-a-link field, then a bookmarklet.
- **Explicit sharing** of an article or link, with or without a public note. Sharing is never inferred from reading or saving.
- **Optional public source list,** so others can browse what you follow without seeing your reading history.
- **Public profiles and basic following,** kept separate from the personal queue.

Housekeeping already identified: tighten the `read_states` insert policy to check entry ownership, close the DNS-rebinding window in the fetch guard, stop two simultaneous refreshes from both fetching, and consider keeping noted items after a source is removed. Later: shareable source lists, follow approvals and blocking, and a modest subscription with no ads and easy cancellation.

## Category

**Resurrection.** Readdo revives the Google Reader experience for today's independent web: chosen sources, chronological reading, portable feeds and a finish line. RSS itself never died. Readdo uses original branding and assets and is not affiliated with Google.

---

## Judge access (private Devpost field): template

> Readdo is free and open to judges through January 29, 2027.
>
> 1. Open https://www.readdo.app in any browser.
> 2. Enter any email address you can read and select "Send sign-in link". Open the link from the email. No password or invitation is needed. If the email doesn't arrive within a minute or two, check spam.
> 3. Add a source: paste a website such as `jalopnik.com` or a feed URL such as `https://www.theverge.com/rss/index.xml`.
> 4. Open an item, write a note, press `n` (or "Mark read and next") until you see "You're all caught up."
> 5. Sign in with the same email in a private window or on a phone. Your sources, read state and notes are there.
>
> Contact: _[owner email]_

## Video outline (target 2:45, hard limit under 3:00)

Record the hosted app at www.readdo.app. Hide real email addresses and the browser's bookmarks and extensions. Check the live rules for what may appear on screen.

| Time | Shot | Narration (short) |
|---|---|---|
| 0:00–0:15 | Title card, then the sign-in page | RSS never died. The calm, chronological place to read it did. |
| 0:15–0:35 | Add a source by typing a website address; the feed is found | Add the sites you follow. Readdo finds their feeds. |
| 0:35–0:55 | The queue: source list with counts, day headings, one list | One queue, in time order. No ranking, nothing inserted. |
| 0:55–1:20 | Open an item, `j` / `k`, then "Mark read and next" | Read here, move with the keyboard, mark read when you choose. |
| 1:20–1:40 | Write a short Markdown note, save | Private notes stay with the article. |
| 1:40–2:00 | Finish the queue: "You're all caught up." | When you're done, Readdo says so, and stops. |
| 2:00–2:15 | Phone: same state, added to the home screen | Same library on every device. |
| 2:15–2:25 | Sources page: import and export opened | Your sources and notes are yours to take. |
| 2:25–2:45 | Repo: `.kiro/specs`, steering, hooks, a review document | Built with Kiro, with structure first: brief, specs, steering, hooks, review. |

---

## Open items for the owner before submitting

- Fill in the contact email in the Judge access template.
- Record and upload the video, then add its URL above.
- Run `/pre-submission` and recheck the live rules.
