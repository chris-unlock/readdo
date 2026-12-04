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
- Visible focus on every control: `focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100`.
- Inputs have a visible `<label>`; hints are linked with `aria-describedby`.
- Results of actions (refresh, mark read, import, save) are announced in an always-rendered `role="status"` element, without moving focus. No toasts or modals that steal focus; `window.confirm` is acceptable for destructive or bulk actions.
- Tap targets at least 40 px tall (`min-h-10`). Layout works at 375 px with no horizontal scrolling; long URLs and titles wrap (`break-words`, `break-all` or `overflow-wrap:anywhere`).
- Text contrast at least 4.5:1 in light and dark mode. Prefer zinc-500 or darker for body text on white.

## Visual direction (owner, 2026-12-03)

An updated throwback to classic feed readers: evocative of that era, never a Google Reader clone, and nothing like Substack.

- The interface explains itself. No eyebrows (small-caps labels above titles), no taglines, no explanatory sentences under headings or buttons, no hint text unless an input is genuinely ambiguous. Visible labels stay.
- Sans-serif throughout, including article text. No serif display or body type.
- Avoid stock AI palettes (ink blue, warm amber, forest green, purple gradients), soft shadows, large radii, pill buttons and card-heavy layouts.

## Style

Tailwind with the zinc palette, matching existing components. Server components by default; `'use client'` only for interaction. Times the reader sees use their own time zone (`components/LocalTime.tsx`), not the server's.
