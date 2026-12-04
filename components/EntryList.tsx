'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { EntryWithReadState } from '@/lib/db'
import { isShortcutEvent } from '@/lib/keys'
import { useReadState } from './useReadState'
import { ReadCheckbox } from './MarkReadButton'

type Entry = EntryWithReadState & { has_note?: boolean }

const noop = () => () => {}
/** False during the server render, true in the browser (dates use the reader's time zone). */
function useInBrowser() {
  return useSyncExternalStore(noop, () => true, () => false)
}

function preview(html: string | null, length = 140): string {
  if (!html) return ''
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length <= length ? text : text.slice(0, length).replace(/\s+\S*$/, '') + '…'
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function dayLabel(d: Date, now: Date) {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(now)) return 'Today'
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday'
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

/**
 * The entry list with classic reader keys (REQ-KB-1): j / k move between
 * items (focus moves to the item's title), o or Enter opens, m toggles read.
 * Items the reader marks here stay in place until the page is left, so the
 * list does not jump while working through it.
 */
export function EntryList({
  entries,
  from,
  showSource = true,
  dayHeadings = true,
}: {
  entries: Entry[]
  /** List context for the entry page's next / previous: queue | source:<id> | read | notes. */
  from: string
  showSource?: boolean
  /** Day headings follow publish dates, so only lists sorted by publish date use them. */
  dayHeadings?: boolean
}) {
  const router = useRouter()
  const inBrowser = useInBrowser()
  const [kept, setKept] = useState<Record<string, { entry: Entry; index: number }>>({})
  const [selected, setSelected] = useState(-1)
  const titleRefs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const toggles = useRef<Record<string, () => void>>({})

  // Rows the reader marked here go back where they were, even when the server
  // list no longer includes them (the queue drops read entries on refresh).
  const rows = useMemo(() => {
    const ids = new Set(entries.map((e) => e.id))
    const extra = Object.values(kept)
      .filter((k) => !ids.has(k.entry.id))
      .sort((a, b) => a.index - b.index)
    if (extra.length === 0) return entries
    const out = [...entries]
    for (const k of extra) out.splice(Math.min(k.index, out.length), 0, k.entry)
    return out
  }, [entries, kept])

  const keep = useCallback((entry: Entry, index: number) => {
    setKept((k) => (k[entry.id] ? k : { ...k, [entry.id]: { entry, index } }))
  }, [])

  const hrefFor = useCallback(
    (id: string) => `/entries/${id}?from=${encodeURIComponent(from)}`,
    [from]
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!isShortcutEvent(e) || rows.length === 0) return
      const move = (i: number) => {
        const next = Math.max(0, Math.min(rows.length - 1, i))
        setSelected(next)
        titleRefs.current[rows[next].id]?.focus()
        titleRefs.current[rows[next].id]?.scrollIntoView({ block: 'nearest' })
      }
      if (e.key === 'j') {
        e.preventDefault()
        move(selected + 1)
      } else if (e.key === 'k') {
        e.preventDefault()
        move(selected < 0 ? 0 : selected - 1)
      } else if ((e.key === 'o' || (e.key === 'Enter' && e.target === document.body)) && selected >= 0) {
        e.preventDefault()
        router.push(hrefFor(rows[selected].id))
      } else if (e.key === 'm' && selected >= 0) {
        e.preventDefault()
        toggles.current[rows[selected].id]?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rows, selected, router, hrefFor])

  const now = new Date()
  // The day heading shown above each row, or null when it continues the same day.
  const headings = rows.map((entry, i) => {
    if (!inBrowser || !dayHeadings) return null
    const d = new Date(entry.published_at)
    const prev = i > 0 ? new Date(rows[i - 1].published_at) : null
    return prev && dayKey(prev) === dayKey(d) ? null : dayLabel(d, now)
  })

  return (
    <ol className="border-t border-rule">
      {rows.map((entry, i) => {
        const date = new Date(entry.published_at)
        const heading = headings[i]
        return (
          <li key={entry.id} aria-current={i === selected ? 'true' : undefined}>
            {heading && (
              <h2 className="border-b border-rule bg-chrome px-2 py-1 text-[13px] font-bold text-muted">
                {heading}
              </h2>
            )}
            <EntryRow
              entry={entry}
              href={hrefFor(entry.id)}
              selected={i === selected}
              showSource={showSource}
              time={!inBrowser ? '' : dayHeadings ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              titleRef={(el) => {
                titleRefs.current[entry.id] = el
              }}
              registerToggle={(fn) => {
                toggles.current[entry.id] = fn
              }}
              onFocus={() => setSelected(i)}
              onTouched={() => keep(entry, i)}
            />
          </li>
        )
      })}
    </ol>
  )
}

function EntryRow({
  entry,
  href,
  selected,
  showSource,
  time,
  titleRef,
  registerToggle,
  onFocus,
  onTouched,
}: {
  entry: Entry
  href: string
  selected: boolean
  showSource: boolean
  time: string
  titleRef: (el: HTMLAnchorElement | null) => void
  registerToggle: (fn: () => void) => void
  onFocus: () => void
  onTouched: () => void
}) {
  const { read, toggle, message } = useReadState(entry.id, entry.is_read)
  const toggleAndKeep = useCallback(() => {
    onTouched()
    void toggle()
  }, [onTouched, toggle])

  useEffect(() => {
    registerToggle(toggleAndKeep)
  }, [registerToggle, toggleAndKeep])

  const text = preview(entry.content_readable)

  return (
    <div
      onFocus={onFocus}
      className={`flex items-start gap-3 border-b border-rule border-l-4 px-2 py-1 sm:items-center sm:py-0 ${
        selected ? 'border-l-select-bar bg-select' : 'border-l-transparent hover:bg-chrome'
      }`}
    >
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        {showSource && (
          <span className="block truncate text-muted sm:w-40 sm:shrink-0">{entry.subscription_title}</span>
        )}
        <Link
          ref={titleRef}
          href={href}
          className="focus-ring block min-h-10 min-w-0 rounded-[2px] py-2.5 sm:flex-1 sm:truncate"
        >
          <span className={read ? 'text-read' : 'font-bold text-link'}>{entry.title}</span>
          {text && <span className="hidden text-muted sm:inline"> – {text}</span>}
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {entry.has_note && <span className="text-muted">Note</span>}
        <span className="hidden w-16 text-right text-muted tabular-nums sm:block">{time}</span>
        <ReadCheckbox read={read} onToggle={toggleAndKeep} message={message} context={entry.title} />
      </div>
    </div>
  )
}
