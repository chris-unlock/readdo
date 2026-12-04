---
inclusion: fileMatch
fileMatchPattern: ["components/**/*.tsx", "app/**/page.tsx", "app/**/layout.tsx", "app/globals.css"]
---

# Calm, accessible reading UI

Readdo should feel quiet and quick. The reasoning is in `docs/drafts/readdo-product-context.md` and PRD §4 and §6.

## Product rules

- No recommendations, trending, streaks, badges that nag, celebratory animation or guilt counters. The unread count is information, not pressure.
- "You're all caught up." stays as written. Nothing replaces a finished queue.
- Order is chronological only (newest or oldest first). No other ranking.
- Reading history and notes are private. No UI implies sharing.

## Accessibility

- Native elements: `<button>` for actions, `<a>` / `Link` for navigation. Everything works with Tab, Enter and Space.
- Visible focus on every control: the `focus-ring` class from `app/globals.css`.
- Inputs have a visible `<label>`; hints are linked with `aria-describedby`.
- Results of actions (refresh, mark read, import, save) are announced in an always-rendered `role="status"` element, without moving focus. No toasts or modals that steal focus; `window.confirm` is acceptable for destructive or bulk actions.
- Tap targets at least 40 px tall (`min-h-10`). Layout works at 375 px with no horizontal scrolling; long URLs and titles wrap (`break-words`, `break-all` or `overflow-wrap:anywhere`).
- Text contrast at least 4.5:1 in light and dark mode; input borders (`--field-border`) at least 3:1. Use the colour tokens (`text-ink`, `text-muted`, `text-link`, `text-read`), which are checked in both modes.

## Visual direction (owner, 2026-12-03)

An updated throwback to classic feed readers: evocative of that era, never a Google Reader clone, and nothing like Substack.

- The interface explains itself. No eyebrows (small-caps labels above titles), no taglines, no explanatory sentences under headings or buttons, no hint text unless an input is genuinely ambiguous. Visible labels stay.
- Exception (owner, 2026-12-04): the signed-out pages introduce the product to first-time visitors. The sign-in page keeps its eyebrow ("The reader, resurrected."), headline, supporting line and closing line, and `/about` keeps its essay. Inside the reader the rule above still applies.
- Sans-serif throughout, including article text. No serif display or body type.
- Avoid stock AI palettes (ink blue, warm amber, forest green, purple gradients), soft shadows, large radii, pill buttons and card-heavy layouts.

## Style

Tailwind with the tokens and component classes in `app/globals.css` (`bg-paper`, `bg-chrome`, `border-rule`, `.btn`, `.btn-primary`, `.field`, `.article-body`); no zinc palette, `dark:` overrides, pills or shadows. The root font size stays 16 px so `min-h-10` is 40 px; text is 14 px on `body`. Server components by default; `'use client'` only for interaction. Times the reader sees use their own time zone (`components/LocalTime.tsx`), not the server's.
