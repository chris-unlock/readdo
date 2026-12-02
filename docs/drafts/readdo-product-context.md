# Readdo — Product Intent, Ethos, and Decision Guardrails

**Version:** 0.1 — companion to [`readdo-prd.md`](./readdo-prd.md)  
**Purpose:** Preserve the reasoning behind Readdo as the PRD is expanded into specs, design, tasks, and code by agents with fresh context.

> **Readdo is a reader that does what you want.**

## 1. Why this exists

Readdo began as a thought experiment: what would happen if we brought back the experience of **Google Reader**, not merely the technology of RSS, and built it with today's tools?

It is also one expression of a broader thesis: **technology works best when people use it with intent and when its demands on them have sensible bounds.**

Much of the modern internet is built around algorithmic feeds tuned to engagement. Those feeds can be effective at holding attention without necessarily reflecting what someone, on reflection, wanted to do with their time. This is a product philosophy and lived observation, **not** a claim that every user dislikes recommendations or that a precise neurological mechanism has been proved.

Readdo explores the alternative: let a person decide whose writing and ideas matter to them, present it faithfully, and get out of the way.

This is **not** primarily an attempt to create a venture-scale business. It is meant to be a cool, useful application, a public example of a particular approach to software, and a way to experiment with spec-driven agentic development. Commercial success beyond paying its own way is not required.

## 2. The non-obvious feature: done means done

**“You're all caught up.”** This is not filler copy for an empty screen. It is a defining product property.

A user follows writers, gets their new pieces, reads or marks them done, and can actually finish. At zero unread, the app does not invent a new reason to remain there. It doesn't append recommendations, trending stories, “people also read,” or social interruptions. Later, newly published content can arrive through subscriptions the user chose.

Do not turn completion into a competing optimization objective. Readdo should not rush people through reading, shame them about a backlog, reward streaks, or impose time limits. Some users may read for two minutes, others for two hours. Both are fine.

**Software that knows when its job is done** is an expression of the ethos.

## 3. Agency is more important than engagement

The app's obligation is to the user's **stated choices**, not a model of what will produce the next click.

- Subscriptions are chosen by users.
- The personal feed is chronological and predictable.
- The user decides when an item is read, saved, noted, shared, or discarded.
- Discovering a source does not automatically subscribe anyone to it.
- Attention is not sold or algorithmically redirected.
- Product success is **usefulness, trust, and user satisfaction**, not minutes in app, scroll depth, virality, or network growth.

“Non-algorithmic” refers to **selection/ranking/recommendation**. Ordinary deterministic software logic—parsing feeds, deduplicating entries, sorting by timestamp, searching one's own collection—is obviously fine. Likewise, **using AI to build Readdo is entirely consistent with declining to use AI to decide what someone should read.**

## 4. Social participation is a continuum, not a requirement

Two users can have entirely different, equally valid experiences:

**Quiet reader:** Follows chosen authors and publications, keeps everything private, reads calmly, makes occasional private notes, and interacts with nobody.

The hackathon demo follows this reader across devices. Someone can finish an article on a laptop, open Readdo on a phone and find their private Markdown note again. Finishing the unread queue should feel safe because the useful things the reader kept are still there.

**Public thinker/curator:** Makes some followed sources visible, shares particular articles, and publishes notes that explain why an argument or trend matters. Other people may find their judgment interesting and discover writers through them.

Most users may fall somewhere between the two. The product must not suggest that an account without followers, shares, or public notes is incomplete.

The social design is about **revealing people's curiosity and judgment**, not creating debate or another performative social network:

- **Sources:** Optionally show authors/publications someone intentionally follows. This is like looking at a person's intellectual bookshelf.
- **Shares:** An article/link can be explicitly shared **without** a note; there is no requirement to perform commentary.
- **Notes:** Every reading item can have private Markdown notes for understanding, reminders, or personal use. A user may deliberately publish commentary when they choose.
- **Reading history:** Never publish someone's actual reading activity automatically. Following a writer, reading an article, and recommending it are different signals.
- **Discovery:** Following other people or browsing their shared sources should be an independent, optional activity, not a mechanism that silently refills the personal unread feed.
- **Conversation:** No comments, outrage incentives, like counts, leaderboards, or repost mechanics in the early product. Don't add them to chase engagement.

Private notes are **private by default**. Subscription visibility and public sharing must be **opt-in**. Public/semi-private/private accounts, follow approval, blocking, and granular source-list visibility are valuable future design questions, not grounds to create a large social system for the hackathon.

## 5. The business model reinforces the product model

The intended service is a **modestly priced subscription**, with **no advertising, no promoted articles, and no selling users' attention**. Pricing, billing intervals, and launch timing are undecided. The hackathon MVP need not collect payments.

Other constraints matter just as much:

- **Easy to cancel:** No retention traps, confusing offboarding, or unnecessary friction.
- **Easy to export:** Users can take subscriptions, notes, saved items, and their own shared material in useful formats. OPML is a natural format for subscriptions; notes and links should also be portable in inspectable formats.
- **Costs scale sensibly with usage:** Prefer a maintainable architecture, shared feed fetching, and modest operating costs. Avoid elaborate infrastructure built for hypothetical explosive growth.
- **No lock-in:** Users should not have to trust Readdo will exist forever in order to build a reading library there.

This is a service meant to **earn its modest fee by being useful**. A user who reads for 15 minutes, finds what they came for, closes the tab, and happily renews is a successful outcome.

The hackathon's mandatory public open-source repository is compatible with this model; open-source code and a paid hosted service are not inherently contradictory. Future licensing and business details can be decided later.

## 6. Personality, naming, and positioning

**Name:** Readdo (`readdo.app`). Chosen for its short, friendly sound and overlapping suggestions of *read + do* and *redo*. Prefer it over the more literal `readnew` because it flows more naturally when spoken. Avoid re-opening naming unless asked.

**Primary tagline (working):** **“A reader that does what you want.”**

**Key moment:** **“You're all caught up.”**

**Useful positioning language (not final copy):**

- A calm place to read the writers you choose.
- Follow what interests you. Discover through people you respect. Be done when you're done.
- A reader that works for the reader.
- We charge you a little so we never have to sell your attention.

**Voice:** Understated, clear, slightly playful, confident, never hectoring or self-congratulatory. Make the behavior demonstrate the values instead of lecturing users about algorithms, dopamine, digital wellness, or morality.

**Design sensibility:** Evoke what people loved about Reader—speed, readable density, familiar controls, predictable state—without replicating Google branding or blindly copying a 2013 interface. Modern typography and responsive layout are welcome. The product should feel like a dependable utility, not a social-media dashboard.

## 7. Tradeoff rules for future agents

When an idea is attractive but conflicts with the ethos, use these decision rules:

1. **Does it serve an explicit user intention?** If not, don't add it.
2. **Does it make the primary queue infinite or unpredictable?** If yes, separate it or reject it.
3. **Does it disclose anything without a deliberate act?** If yes, redesign it.
4. **Does it make quiet users second-class?** If yes, redesign it.
5. **Does it encourage return visits primarily to lift engagement?** If yes, reject it.
6. **Does it create lock-in or unnecessary operating costs?** Prefer a portable, simpler alternative.
7. **Is it essential to demonstrate Resurrection in the hackathon?** Prioritize a polished reading loop over a catalogue of unfinished extras.
8. **Could the feature be useful to some users but optional for everyone else?** Prefer a clear opt-in to a new default experience.

**Common mistakes to avoid:** Adding AI summaries/recommendations because Kiro uses AI; inserting shared articles directly into the personal unread queue; public-by-default reading activity; complicated “social growth” mechanics; making notes public on save; confusing a homepage full of content with a well-designed reading tool; treating “minutes spent reading” as the success metric.

## 8. What should remain open

This context is intentionally about **intent and constraints**, not exact implementation. Preserve room to decide: infrastructure, UI layout, supported feed edge cases, how public source lists are organized, the right sequence for social features, and pricing. If a new agent proposes something outside scope, it should name the tradeoff and ask for approval rather than silently expanding the product.

**Key practical constraint:** Kiroween 2026 has a hard submission deadline of **December 4, 2026, 2:00 PM Pacific**. Build a demonstrably useful Readdo before building its entire possible future.

---

*This document captures product intent from the original project discussion. Contest-specific compliance requirements are documented in `readdo-prd.md` and the official rules: https://kiroween.devpost.com/rules.*
