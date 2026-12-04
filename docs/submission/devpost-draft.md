# Readdo: Devpost submission draft

**Status:** Draft for owner review. Recheck the live rules at https://kiroween.devpost.com/rules before submitting. Deadline: Friday, December 4, 2026, 2:00 PM Pacific.

- **Project name:** Readdo
- **Tagline:** A reader that does what you want.
- **Category:** Resurrection
- **Live app:** https://www.readdo.app
- **Repository:** https://github.com/chris-unlock/readdo (MIT, `.kiro/` committed at the root)
- **Video:** _YouTube URL, public, under three minutes_
- **Built with:** Kiro, Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (Auth, Postgres), Resend, Vercel, fast-xml-parser, Mozilla Readability, jsdom, sanitize-html, markdown-it, Vitest

---

## Inspiration

RSS is still everywhere. Blogs, public Substack newsletters and podcasts all publish feeds. The thing that died in 2013 was a popular, dependable place to read them: a list of sources you picked, shown in time order, with read and unread state that followed you from laptop to phone, and an unread count that could reach zero.

Most of what replaced it decides what you see and has no end. We wanted to bring back the older experience with today's tools. You follow the writers you chose, read in chronological order, keep notes on what mattered, and stop when you're done. The defining moment is a single line of text: "You're all caught up." After that Readdo shows nothing else.

## What it does

Live on https://www.readdo.app:

- **Sign in with your email.** Readdo sends a magic link and needs no password. Your library, read state and notes are the same on every device you sign in from.
- **Subscribe to any public RSS or Atom feed**, including public Substack newsletters and podcast feeds. Episodes appear as entries; there's no player. A new subscription loads the ten most recent entries. A bad or unreachable feed gives a specific message and doesn't affect your other sources.
- **Read one chronological queue.** Unread entries from all your sources appear in publication order, oldest first, with a stable tie-break. Readdo doesn't rank, recommend or insert anything.
- **Browse a single source** on its own page.
- **Read the entry** with its source, date, author and a link to the original. The article text is extracted and sanitized. When a feed carries too little text, Readdo points you to the original.
- **Mark entries read or unread** from the queue without opening them. Opening an entry never marks it read.
- **Finish.** When the last entry is marked read, the queue says "You're all caught up." It offers two quiet links, to read entries and to your subscriptions, and nothing else.
- **Keep private Markdown notes** on any entry. Notes are stored exactly as typed, stay with the entry whether it's read or unread, and are visible only to you.
- **Find things again.** The Read page lists everything you've read (most recent first) and, separately, every entry with a note.
- **Unsubscribe safely.** If a source has notes, Readdo tells you how many will be deleted and asks before removing it.

> **Pending spec 03: confirm before submission.** These are being built now. Move each line into the list above only after it passes the hosted walkthrough (spec 03 tasks.md, T8 P1–P8). Otherwise delete it.
>
> - **Refresh** all sources or one source on request. New entries are added; read state and notes are untouched. Readdo doesn't poll in the background.
> - **Failed sources** keep their entries and show the reason, and the queue shows a single quiet notice linking to them.
> - **Add a website instead of a feed.** Readdo finds the site's advertised RSS/Atom feed, or tries common feed paths.
> - **OPML import and export.** Bring a collection from another reader, up to 50 new feeds per file with a result line per feed. Re-importing changes nothing. Export your subscriptions as standard OPML 2.0.
> - **Mark all read** on the queue or a source page, after a confirmation that states the count.
> - **Newest first or oldest first**, remembered on each device. *If this ships, change "oldest first" in the queue line above to "newest first by default".*
> - **Add to home screen.** Readdo installs on a phone with its own name and original icon.

## How we built it

- **Next.js 16 App Router.** Server components read the signed-in user's data on the server, and route handlers handle writes. The app is hosted on Vercel.
- **Supabase Auth and Postgres.** Magic-link email goes out through Resend. Every table has row-level security keyed on `auth.uid()` and explicit grants. Signed-out clients get no table access.
- **Feed pipeline.** Feeds are fetched server-side under a strict policy: HTTP(S) only, private and internal addresses refused after DNS resolution, every redirect hop re-checked, a 10-second limit including the body, and a 5 MB cap. They are parsed with entity processing off. Article text is extracted with Mozilla Readability and cleaned with sanitize-html against an allowlist. Entries carry a stable key, and a duplicate insert is ignored, so it can never reset read state.
- **Safe notes.** Notes are rendered with markdown-it with raw HTML and images turned off. Only http, https and mailto links are allowed.
- **Schema as migrations.** All schema changes are numbered Supabase CLI migrations, tested on a local Docker stack before `supabase db push` to production. A build-time migration gate fails a Vercel production build when the cloud database is behind the code.
- **Tests aimed at real risks.** After spec 02, the default Vitest suite had 111 tests: fetch safety, feed parsing and sanitizing, API session checks, note ownership, 36 hostile Markdown inputs, and the migration gate. A separate local database test (7 tests) signs in two real users against the Docker stack and confirms one can't read or change the other's notes. Mutation checks showed the ownership and renderer tests fail when those protections are removed. _Pending spec 03: update counts from the final worklog entry._

## How we used Kiro

Kiro did the product engineering: it turned a product brief into specs, chose the architecture, wrote the code and tests, and kept a written record. The brief was a PRD and a product-context note that set out Chris's own ideas for the product, why it is worth building and what it must never become, written before the Kiro work began. Everything Kiro produced is in the repository.

**Specs, requirements first.** There is one spec per increment, each moving from requirements to design to tasks:

- `01-signed-in-reading-loop` turned the PRD's judge walkthrough into numbered requirements (REQ-AUTH, REQ-SUB, REQ-QUEUE and others) and six acceptance scenarios. The design picked the stack and the fetch-safety approach. The six tasks each end in a check. When the owner switched the auth provider mid-design (from Clerk to Supabase Auth with Resend), requirements, design and tasks were revised together before any code was written.
- `02-private-notes` wrote down five open product questions with options and a proposed default before design. Examples: what happens to notes on unsubscribe, how the read list is ordered, and whether to autosave. The owner chose each, and the design recorded why, for instance warn-and-confirm on unsubscribe now, with keeping noted entries as later work.
- `03-complete-p0` is being built now by a Kiro orchestrator running parallel sub-agents. Each track owns a fixed set of files, and the orchestrator integrates, runs the full checks and commits. This document was drafted by one of those tracks.

**Steering that changed outcomes.** Two always-included steering files hold the project's rules.

- `readdo.md` requires that new dependencies be pinned to an exact version at least seven days old. That rule is why `markdown-it` is pinned at 15.0.3 and why `jsdom` is held at 26.1.0. It also directs automated tests at ownership, unsafe fetching and duplicate entries instead of broad coverage. A dated plan and a worklog entry are required for every piece of work.
- `database.md` was added after a fresh Supabase project turned out not to grant the API roles any table access. Migration `0002_api_grants` fixed the existing tables. The steering now requires RLS and explicit grants in the same migration as any new table, so the problem can't recur. It also prevents the two easiest ways to lose data or desync production: pasting SQL into the dashboard, and running `supabase db reset` or `db push` without the owner reading the dry run first.

**Decisions made in the build**

- **Fetch hardening.** A review of the first fetch guard found that it resolved names with `dns.resolve4`. That call fails on IP literals, and the failure was swallowed, so `http://169.254.169.254/` (the cloud metadata address) was not blocked. An earlier acceptance check had only passed because Vercel couldn't reach that address. Kiro rewrote `lib/feed/fetch.ts`. It now checks IP literals directly, covers IPv6 and IPv4-mapped forms, uses `dns.lookup` to match what `fetch` does, follows redirects by hand with each hop validated, and keeps the timeout armed through the body download. Regression tests use IP literals so the gap can't quietly return.
- **Migration gate.** The owner wanted a guarantee that code needing a new column could never go live before the column existed. Kiro added a tiny public `schema_version()` function (migration 0004) and a pre-build script. The script fails Vercel production builds when the cloud database is behind the repository, warns on previews and skips locally. Because a failed build never replaces the live deployment, the site keeps serving the last good version.
- **Fetch before write** (spec 03). A subscription row is created only after its feed has been fetched and parsed, which replaces create-then-roll-back.
- **Deliberate deviations recorded.** Kiro recorded several departures from the plan with reasons: Next.js 16 instead of 14, Cache Components turned off because every page is per-user, and `jsdom` pinned after version 31 failed only in Vercel's function bundle.

**Retro lessons we wrote down**

- A dependency that loads fine locally can fail in Vercel's traced bundle. After a major bump of anything ESM-only or Node-native, deploy a preview and exercise the route.
- A "blocked address" test has to use an IP literal, not only a hostname.
- Set temporary environment variables on the child process, never in a shared shell. One leaked test URL broke the owner's dev server.
- Close to a deadline, stop and check with the owner after the first unexpected failure in local infrastructure.

**Hooks.** A guard hook runs before every agent tool call and blocks editing generated database types, touching `.env.local`, resetting the local database, or pushing to production without a dry run. On its first run it blocked one of the agent's own commands. A second hook runs the tests related to any feed or API file the agent saves, and a third restates the migration rules when a migration is saved. Steering files load by file pattern (fetch safety for feed code, accessibility rules for UI code), and a read-only reviewer agent checks diffs for ownership, fetch safety and data loss.

## Challenges we ran into

- **A production-only failure.** `jsdom` 31 worked locally but returned HTTP 500 on Vercel (`ERR_REQUIRE_ESM` from a transitive dependency). We pinned 26.1.0 and adopted the preview-first rule.
- **A fetch guard that looked right and wasn't.** The cloud metadata address slipped through the first version of the guard. The acceptance check passed for the wrong reason, which is why the fix came with tests built from IP literals.
- **Supabase defaults changed.** New projects no longer auto-grant table access, so the first fresh database returned permission errors until explicit grants were added.
- **Builds that tried to prerender per-user pages.** The scaffold enabled Cache Components, and the build failed prerendering `/` because every page reads the session cookie.
- **Time.** Testing scope was trimmed deliberately to ownership, unsafe input and data loss, with the rest checked by hand on the hosted app.

## Accomplishments that we're proud of

- The finished state is real. When you're done, Readdo says so and stops.
- Ownership is enforced twice, by row-level security in Postgres and by session checks in every route. A two-user test against a real local database confirms it for notes.
- Untrusted input is handled by construction. The fetch policy blocks internal addresses at every redirect hop, feed HTML is allowlisted, and notes can't contain raw HTML.
- Schema changes and deploys can't drift apart: the migration gate stops a production build that would run ahead of its database.
- The repository shows how the app was built, with specs, steering, dated plans and a worklog that includes what went wrong.

## What we learned

- Writing the product's values as testable requirements, such as "no content replaces the finished queue" and "opening an entry doesn't mark it read", kept them from eroding during the build.
- Steering pays off fastest when it records a lesson right after it's learned, as with explicit grants.
- A test that passes for the wrong reason is worse than no test. Check why a security test passes.

## What's next for Readdo

These are future plans, not built yet. They come from the PRD's P1 list:

- **Full personal data export** of subscriptions, notes and saved links in open formats. This is required before any paid plan.
- **Save any URL**, starting with a paste-a-link field, then a bookmarklet.
- **Explicit sharing** of an article or link, with or without a public note. Sharing is never inferred from reading or saving.
- **Optional public subscription list,** so others can browse the sources you follow without seeing your reading history.
- **Public profiles and basic following,** kept separate from the personal queue.

Housekeeping already identified: tighten the `read_states` insert policy to check entry ownership, close the DNS-rebinding window in the fetch guard, and consider keeping noted entries after unsubscribe. Later (P2): shareable source lists, follow approvals and blocking, and a modest subscription with no ads and easy cancellation.

## Category

**Resurrection.** Readdo revives the Google Reader experience for today's independent web: chosen sources, chronological reading, portable feeds and a finish line. RSS itself never died. Readdo uses original branding and assets and is not affiliated with Google.

---

## Judge access (private Devpost field): template

> Readdo is free and open to judges through January 29, 2027.
>
> 1. Open https://www.readdo.app in any browser.
> 2. Enter an email address you can read and select "Send sign-in link". Open the link from the email. No password or invitation is needed. If the email doesn't arrive within a minute or two, check spam.
> 3. On the empty library, add a feed URL, for example: _[demo feed URL the project has permission to show]_ and _[second feed URL]_.
> 4. Open an entry, write a note, mark it read, and keep marking entries read until you see "You're all caught up."
> 5. Sign in with the same email in a private window or on a phone. Your subscriptions, read state and notes are there.
>
> _[If a pre-made judge account is used instead: email address, how the sign-in link reaches the judge, and who to contact.]_
> Contact: _[owner email]_

## Video outline (target 2:45, hard limit under 3:00)

Record the hosted app at www.readdo.app. Use only original Readdo screens, the demo feeds the project has permission to show, and no music, or only music you made or that is licensed for this use. Hide real email addresses and the browser's bookmarks and extensions.

| Time | Shot | Narration (short) |
|---|---|---|
| 0:00–0:15 | Title card: "Readdo, a reader that does what you want", then the empty library | RSS never died. The calm, chronological place to read it did. |
| 0:15–0:30 | Sign-in page, email entered, the link opened (email address blurred) | Sign in with your email, no password. |
| 0:30–0:55 | Add the first demo feed by URL, then a second; entries appear | Pick your sources. Readdo loads their recent posts. |
| 0:55–1:15 | Unified queue, then a source page | One queue, in publication order. No ranking, nothing inserted. |
| 1:15–1:40 | Open an entry: source, date, original link, readable text | Read it here, or go to the original. Opening doesn't mark it read; you do. |
| 1:40–2:00 | Write a short Markdown note, save, mark read | Private notes stay with the article. |
| 2:00–2:20 | Mark remaining entries read; "You're all caught up." | When you're done, Readdo says so, and stops. |
| 2:20–2:35 | Second browser or phone: same queue state; Read page, "With notes" filter, the note | Same library on every device. Your notes are still there. |
| 2:35–2:45 | Quick cut: `.kiro/specs`, `.kiro/steering`, WORKLOG.md in the repo | Built with Kiro, from specs to steering to a written record. |

> **Pending spec 03: shots to add only if verified.** Website URL discovery (about 10 s), OPML import results (about 10 s), Refresh with a failing source notice (about 10 s), add to home screen (about 5 s). To stay under 3:00, shorten the source-page and entry shots to make room.

---

## Open items for the owner before submitting

- Choose the judge sign-in method (self-serve magic link, or a pre-made account) and fill in the Judge access template.
- Choose the two demo feeds the project has permission to show, plus one unavailable feed for the failure demo.
- Judge access: judges sign in with any email address (magic link). No shared account is needed.
- Demo feed: decide which feed appears in the video (see the plan's submission notes).
- Move or delete each "Pending spec 03" block after the T8 walkthrough, and update test counts from the final worklog entry.
