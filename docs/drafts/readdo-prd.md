# Readdo — High-Level Product Requirements Document

**Version:** 0.2 — hackathon planning handoff  
**Date:** November 30, 2026  
**Product/domain:** readdo.app  
**Hackathon:** Kiroween 2026 — **Resurrection** category  
**Companion:** [`readdo-product-context.md`](./readdo-product-context.md)  
**Status:** Product direction agreed; technical design and implementation details deliberately open.

> **Product promise:** *A reader that does what you want.*
>
> Follow what interests you, read it in chronological order, save or annotate what matters, and be done when you're done.

## 1. Executive summary

Readdo is an intentional, non-algorithmic reading application inspired by the discontinued **Google Reader** experience. It brings blogs, independent publications, public Substack feeds, podcast episode feeds, and other RSS/Atom sources into one quiet reading environment.

Unlike engagement-oriented feeds, Readdo shows content from **sources the user deliberately chooses**, in **chronological order**. The unread queue is **finite**: articles can be read or marked done, and when nothing remains, Readdo says **“You're all caught up.”** It does not fill the space with recommendations or other content.

A later, optional social layer helps people discover writers and ideas through **other people's curiosity and judgment**: users may choose to reveal publications they subscribe to and explicitly share articles or links, with or without public notes. A user who wants a purely private reading tool is equally well served.

The long-term business model is a **modestly priced paid subscription**, with **no ads or promoted posts**, easy cancellation, and comprehensive, usable data export. Billing is **not required for the hackathon MVP**.

This PRD defines product outcomes, scope, and acceptance expectations for a separate agent/Kiro session. It does **not** mandate a framework, database schema, endpoint design, or exact UI.

## 2. Resurrection category: what is being brought back?

**The dead product is Google Reader (discontinued in 2013), not RSS.** RSS/Atom remains active infrastructure; the lost experience is a reliable, user-controlled place to follow the open web without platform-driven selection and engagement incentives.

**What Readdo resurrects:**

- Direct subscriptions to selected sources rather than a platform-curated feed.
- A unified, straightforward chronological reading queue.
- Read/unread state and the satisfying sense of having finished.
- Low-friction discovery through the writers and sources that thoughtful people choose to follow.
- Interoperability through open feed formats and portable subscriptions.

**What makes the resurrection relevant now:**

- Modern independent publishing sources, including public Substack and podcast RSS feeds.
- A modern, responsive reading experience and convenient ways to save reading from around the web.
- Private-by-default annotation and **optional**, user-directed discovery/sharing.
- A deliberate alternative to products optimized to extend sessions, not necessarily satisfy intentions.
- Modern agentic development **using Kiro** to create a useful product whose reading experience does not itself require AI.

Do not use the Google Reader name, logo, or other third-party branding as Readdo's identity. Historical comparison may explain the inspiration; the app and demo should use original visual assets and respect third-party rights.

## 3. Audience and jobs to be done

**Primary audience:** People who regularly read independent writing and want to choose their own sources—former Reader users, blog/newsletter readers, researchers, creators, and technically curious people tired of algorithmically mediated discovery.

**Core job:** “Give me one calm place to read the things I chose to follow, keep track of what I've handled, and stop when I'm finished.”

**Secondary jobs:**

- “Keep useful notes on what I read without publishing them.”
- “Save a link I encounter elsewhere for later.”
- “Learn which authors and publications interesting people follow.”
- “Pass along a worthwhile article, optionally explaining why it matters.”
- “Take my subscriptions, notes, and saved items elsewhere whenever I want.”

The product must not require users to socialize, publish, maintain an audience, or optimize their reading habits.

## 4. Non-negotiable product behaviors

1. **Intentional inputs.** Content enters the primary reading feed because the user subscribed to its source, not because Readdo predicted engagement.
2. **Chronology.** No algorithmic ranking, trending, popularity signals, promoted placement, or covert rearrangement. Define and consistently apply a deterministic timestamp ordering rule during detailed specification.
3. **Finite completion.** The unread reading queue can reach zero; the honest empty state is **“You're all caught up.”** Never refill that state with suggestions. New posts can naturally arrive later.
4. **Reading is not publishing.** Reading history is private. Saving, taking a note, sharing a link, and revealing a subscription are distinct user intentions.
5. **Social is optional.** A calm, private reader and a public-facing, annotated reading presence are both valid ways to use Readdo, with many states in between.
6. **Privacy by default.** Notes and subscription lists are private unless deliberately made visible. There is no implicit broadcast of reading behavior.
7. **No attention monetization.** No advertising, sponsored posts, engagement loops, or recommendation engine. This applies to future product development as well as the MVP.
8. **Portability.** Export must be easy, useful, and independent of a continued Readdo subscription.

For interpretation and tradeoffs, see the companion product-context document.

## 5. Product capabilities and scope

Priority codes: **P0** = minimum credible hackathon submission; **P1** = high-value stretch / next increment; **P2** = future direction. Priorities can be refined during Kiro planning, but the core reading experience cannot be sacrificed for breadth.

| Capability | Priority | Desired outcome |
|---|---|---|
| User identity and persistent state | P0 | Signing in on another device restores the same private library and read state. |
| Subscribe by feed or website URL | P0 | Add sources easily; attempt feed discovery when given a website URL; give understandable errors. |
| RSS/Atom ingestion | P0 | Show entries from supported public feeds without duplicating them. |
| Public Substack / podcast RSS | P0 | Treat public posts and podcast episodes as feed entries; playback is not needed. |
| Unified chronological reading queue | P0 | See chosen sources together; browse source-specific entries; no recommendation ranking. |
| Read/unread controls | P0 | Mark individual entries done; optionally mark a group/all as read; state persists. |
| Real completion state | P0 | When all unread items are handled, show “You're all caught up” and nothing that replaces the finished queue. |
| Private Markdown notes | P0 | Record notes against entries; private unless explicitly published in a later sharing workflow. |
| OPML import/export | P0 | Import an existing feed collection and export subscriptions in an interoperable format. |
| Usable, responsive reading interface | P0 | Comfortable desktop experience and functional mobile browser layout; practical keyboard/accessibility support. |
| Full personal data export | P1 | Portable export of saved links, notes, subscriptions, and user-created shared material, using open/inspectable formats. |
| Save arbitrary URLs + bookmarklet | P1 | Save reading encountered elsewhere; a simple paste-URL route can precede the bookmarklet. |
| Explicit share of article or link | P1 | Publish a deliberate share with or without a public note; never infer a share from reading or saving. |
| Optional public subscription visibility | P1 | User can let others browse followed authors/publications without disclosing reading history. |
| Public profile and basic following | P1 | Discover shared links and optionally visible sources from other people, separately from the main reading queue. |
| Shareable subscription folders/lists | P2 | Create curated source collections others may browse or import. |
| Follow approvals, blocking, granular permissions | P2 | More sophisticated social/privacy controls, designed and tested before broad public social launch. |
| Subscription billing | P2 | Modest recurring subscription, straightforward cancellation, no ad-supported tier. |
| Advanced content extraction, podcast playback, integrations | P2 | Evaluate only after the core reading product is useful and dependable. |

**Privacy release rule:** A social capability must not launch merely because its UI is complete. It must have coherent access rules, private-by-default states, and working authorization checks. If those cannot be completed safely, omit social from the hackathon build rather than shipping partial privacy.

### 5.1 Subscribe and read

- Users add public feed URLs or website URLs; Readdo discovers and reads supported RSS/Atom feeds where available.
- Users control which sources remain in their library and can unsubscribe.
- Each feed entry has source attribution and a path to its original publication.
- Entries are presented chronologically, with predictable read/unread behavior.
- The interface emphasizes fast, comfortable reading over dashboards or dense feature menus.
- Malformed, stale, unavailable, and duplicate feeds should be handled gracefully; detailed recovery behavior belongs in the implementation specs.

### 5.2 Finish what you came to do

- Users can mark an entry as read without needing to open it, and can correct an accidental action.
- The unread queue is finite at a given point in time; it is not artificially replenished as items are completed.
- Once unread count reaches zero, the app displays **“You're all caught up.”**
- Users can clear a backlog intentionally without guilt messaging, streaks, or pressure to read every item.
- Saved items and notes are not deleted merely because an article is marked read.

### 5.3 Notes, saving, and sharing

- Notes attach to reading items and accept Markdown; **private is the default**.
- Saving an item for later does **not** imply making it public.
- If sharing ships: users explicitly select **Share**, and may share the link alone or a link with commentary.
- If public notes ship: publishing a note is a deliberate separate choice, never the side effect of saving it.
- Other users cannot comment on notes in the initial product. No likes, repost chains, or activity-based ranking.

### 5.4 People-powered discovery (optional layer)

- Users may elect to expose the authors/publications they subscribe to.
- Users may follow others and browse what those people **intentionally share**.
- Discovery is separated from the personal unread queue, not inserted into it.
- Following a person does not automatically subscribe the follower to that person's sources or reveal anyone's private reading history.
- Visibility and blocking/approval mechanics must be defined before broad deployment. Avoid overbuilding social graph infrastructure for the hackathon.

## 6. Experience requirements

**Desired feel:** Familiar in spirit to early feed readers, but not a pixel-for-pixel recreation. Calm, quick, readable, straightforward, and respectful of the user's attention. Make the main reading activity exceptionally easy.

**Key states to design deliberately:** Fresh account / no subscriptions; feed-add success or failure; populated unread queue; individual item opened; item marked read; private notes editing; empty unread queue; imported feeds; disconnected or failed source. If social is implemented, also show a privacy-safe shared item and optional public subscription view.

**Interaction guidance:** Minimize navigational friction; don't require a tutorial to understand the core flow. Support keyboard use where it improves speed. Avoid gamification, celebratory nagging, infinite recommended content, and guilt-inducing counters.

## 7. Quality and operational constraints (high level)

- **Dependability:** Fetched entries should not silently disappear, duplicate repeatedly, or reorder unpredictably. Read state and notes must persist correctly.
- **Safety:** Treat fetched feeds, HTML, links, and user-supplied URLs as untrusted input. Design for safe rendering and server-side fetching (including protection against internal-network URL fetches); don't expose another user's private data.
- **Interoperability:** Respect public feed formats and source attribution. Preserve original links. Do not promise access to paid or private Substack content.
- **Rights and licensing:** Comply with feed, API, and third-party licensing terms; avoid unauthorized full-text republication. Readdo is a reader, not a way to evade paywalls.
- **Accessibility:** Usable typography, keyboard access, sensible focus behavior, contrast, and mobile browser support.
- **Cost discipline:** Favor simple managed infrastructure, shared polling per source, and usage-linked cost drivers; avoid unnecessary recurring complexity. Specific hosting/DB decisions remain open.
- **Privacy/portability:** User ownership of notes and exportable data is part of the design, not a post-launch add-on.

## 8. Representative user journeys / success checks

Use these as starting acceptance scenarios, **not** as a substitute for detailed Kiro requirements:

1. **First read:** A new user adds a supported public feed, sees entries from it, opens one, marks entries read, and later sees the state preserved.
2. **Chronological truth:** Entries from multiple sources appear in predictable chronological order. No popular or sponsored content is inserted ahead of them.
3. **Actual completion:** When a user marks the last unread entry done, Readdo displays **“You're all caught up.”** It does not immediately offer a replacement stream.
4. **Graceful feed failure:** A malformed or unavailable source results in a useful message, without breaking the user's other subscriptions.
5. **Private notes:** A user writes Markdown notes. Another user cannot see them unless they have been explicitly published through a supported sharing action.
6. **Portability:** A user imports OPML and can export their subscriptions. A broader export becomes a required pre-billing capability even if it misses the hackathon deadline.
7. **Social, if implemented:** A user explicitly shares a link (with or without a note), and someone else can see that share; unshared reading and private notes remain invisible.
8. **Working submission:** A judge can open the hosted app and complete the advertised core flow without special developer intervention.

The primary measure of success is **successful user-directed reading and completion**, not dwell time or frequency of return visits.

## 9. Hackathon milestones and judge walkthrough

**First hosted checkpoint.** A judge signs in, adds two public feed URLs, opens an attributed entry, marks it read and finishes the queue. Signing into the same account in a fresh browser restores the subscriptions and read state. Use an established authentication service or library. Choose the provider in design and check the judge can sign in without the developer present.

**First addition to that loop.** The reader writes a private Markdown note, marks the entry read and retrieves the note from the same article on a second device. Give the reader a way back to read entries from a finished queue. Verify a second account cannot read or change the first account's note, subscriptions or reading state, including through direct requests.

**Complete the remaining P0 work.** Check website feed discovery, unsubscribe, source-specific browsing, OPML round-trip and repeat import, and representative RSS/Atom, public newsletter and podcast feeds. Confirm keyboard operation and mobile readability. If time threatens submission, bring the owner a specific proposal to defer discovery or OPML. Both are still P0. Start stretch work only after the hosted walkthrough and submission materials are ready.

**Rehearse the submission.** Use a repeatable judge setup with a short feed the project has permission to show. Walk the hosted flow in a fresh browser, including an unavailable feed that leaves the rest of the library usable. Record the actual app, check judge access and complete the deliverables in section 11. Reserve the final work block for this rehearsal and submission.

## 10. First Kiro session

Open this folder in Kiro and start a **Requirements-First Feature Spec** for the signed-in reading loop. Read this PRD, the companion context and workspace steering. Start with requirements for the first hosted checkpoint. In design, choose the smallest maintainable auth, storage and fetch arrangement that proves the cross-device journey. In tasks, put the hosted checkpoint first and private notes immediately after it. Expand subsequent specs as their work comes due. See [Kiro Specs](https://kiro.dev/docs/specs/).

Give Kiro these proposed defaults to evaluate in requirements review:

- A subscription starts with a bounded batch. For the demo, try ten recent entries per source, newest first. Use publication time when available, then a stored first-seen timestamp, then a stable identifier to break ties.
- Fetch on subscribe and on explicit refresh. Opening an item lets the reader inspect it. Mark read and mark unread are explicit, reversible actions. Finishing the last item leaves the caught-up message visible until the reader chooses to refresh or add a source. A fresh library invites the first subscription.
- Refreshing an unchanged feed preserves item identity, read state and notes. A failed refresh retains previously loaded articles. Display feed-supplied text with attribution and an original link. Use plain text for untrusted excerpts and safe rendering for Markdown.
- Enforce account ownership on the server. Bound network time, response size and imported feed counts. Accept only public HTTP(S) feed destinations, including after redirects and DNS resolution. Apply the same fetch policy to discovery and OPML imports and disable external XML entities.

Verify the named risks with small regression checks and rehearse the complete judge journey. Record useful Kiro decisions and genuine artifacts as the build proceeds.

## 11. Kiroween 2026 compliance and submission checklist

This section summarizes the **official rules** and is not a replacement for reviewing them. Recheck the live rules immediately before submission: https://kiroween.devpost.com/rules

- **Category:** Resurrection — revive dead technology using today's innovations or by addressing tomorrow's problems. Present Readdo as a resurrection of the **Google Reader experience** for the modern independent web.
- **Project timing:** Newly developed during the contest's **October 30–December 4, 2026 submission period**. Standard frameworks/libraries/starters are permitted; disclose other pre-existing incorporated code/work.
- **Submission deadline:** **Friday, December 4, 2026, 2:00 PM Pacific**. No late submission or extension.
- **Required technology:** A functional application built with **Kiro** (IDE, CLI, Web, and/or Crew). Insufficient Kiro use can disqualify an entry.
- **Hosted app:** Publicly reachable functional URL; supply usable judge credentials/instructions in the designated private Devpost field if needed.
- **GitHub:** **Public GitHub repository** (not GitLab/Bitbucket), with source/assets/instructions and an **open-source license** visible in the repository.
- **Kiro artifacts:** Commit `.kiro/` at the **repository root**, showing real specs, steering, hooks, etc. Do **not** gitignore it.
- **Video:** Public **YouTube** demo, **under three minutes**, showing the actual app functioning; avoid unlicensed third-party trademarks, copyrighted media, and music.
- **Written submission:** Feature/functionality description, selected category, and a credible account of **how Kiro was used**, including meaningful spec/steering/hook practices where applicable. Describe only features actually implemented.
- **Judging access:** Keep the app available **free of charge and unrestricted for judges** through the end of judging (**January 29, 2027**).
- **Judging:** Five **equally weighted 20% criteria**: Potential Impact, Technological Implementation (Kiro), Design, Innovation/Idea, and Presentation. Optimize for a coherent, working experience rather than raw feature count.
- **Optional Kiro credits:** If useful, request any applicable allotment by **Tuesday, December 1, 2026, noon Pacific**; this deadline is earlier than the submission deadline.

**Practical submission narrative:** *What died was not RSS but a user-controlled reading experience. Readdo restores it for today's decentralized publishing ecosystem, with deliberate completion, portable libraries, and optional people-powered discovery. Kiro helped translate a strong product philosophy into testable behavior and a working app.*

## 12. Explicitly deferred decisions

Leave these to follow-on specs/discussion unless needed to resolve a blocker: exact hosting and database, auth provider, app framework, feed polling architecture, mobile-first versus desktop-first refinements, subscription price and payment provider, source-list visibility granularity, follower approval and blocking policy, full-text extraction, newsletter-by-email ingestion, podcast playback, and whether social ships in the hackathon version.

Do **not** assume these features are approved merely because they're mentioned here.

---

### Sources used to prepare this handoff

- Official Kiroween 2026 rules: https://kiroween.devpost.com/rules (checked November 25, 2026).
- Kiroween overview and submission guidance: https://kiroween.devpost.com/.
- [Kiro Specs](https://kiro.dev/docs/specs/) and [workspace steering](https://kiro.dev/docs/steering/).
- Readdo product decisions from the originating discussion, captured in `readdo-product-context.md`.
