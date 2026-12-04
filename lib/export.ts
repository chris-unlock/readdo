import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './supabase/types'

// "Export all my data" (spec 04, REQ-EXP-1/2). Every query filters on the
// caller's user id on top of RLS, and pages past PostgREST's row cap.

type Client = SupabaseClient<Database>

export const EXPORT_VERSION = 1
/** PostgREST max rows per request (supabase/config.toml `max_rows`). */
export const EXPORT_PAGE_SIZE = 1000

// ─── Types ───────────────────────────────────────────────────────────────────

export type ExportSubscription = {
  title: string
  feed_url: string
  site_url: string | null
  created_at: string
}

export type ExportNote = {
  /** The Markdown source exactly as stored. */
  body: string
  created_at: string
  updated_at: string
  entry: {
    title: string
    link: string
    author: string | null
    published_at: string
    source_title: string
  }
}

export type ExportReadEntry = {
  title: string
  link: string
  source_title: string
  published_at: string
  read_at: string
}

export type ReaddoExport = {
  version: typeof EXPORT_VERSION
  exported_at: string
  account: { email: string | null }
  subscriptions: ExportSubscription[]
  notes: ExportNote[]
  read_entries: ExportReadEntry[]
}

/** Thrown when a query fails. The message never contains row data. */
export class ExportError extends Error {}

// ─── Queries ─────────────────────────────────────────────────────────────────

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/** Fetch every row of an ordered query, one `range` page at a time. */
async function fetchAll<T>(
  what: string,
  page: (from: number, to: number) => Page<T>,
  pageSize = EXPORT_PAGE_SIZE
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1)
    // PostgREST error messages describe the query, not the data; keep only a label.
    if (error) throw new ExportError(`Could not load ${what}.`)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }
  return rows
}

type EntryJoin = {
  title: string
  link: string
  author?: string | null
  published_at: string
  subscriptions: { title: string | null } | null
}

type NoteRow = { body: string; created_at: string; updated_at: string; feed_entries: EntryJoin | null }
type ReadRow = { read_at: string; feed_entries: EntryJoin | null }

/**
 * Collect the signed-in user's subscriptions, notes and read entries.
 * `userId` must come from `supabase.auth.getUser()` in the caller.
 */
export async function collectExport(
  supabase: Client,
  user: { id: string; email?: string | null },
  now: Date = new Date()
): Promise<ReaddoExport> {
  const [subscriptions, notes, reads] = await Promise.all([
    fetchAll('subscriptions', (from, to) =>
      supabase
        .from('subscriptions')
        .select('title, feed_url, site_url, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAll('notes', (from, to) =>
      supabase
        .from('notes')
        .select(
          `body, created_at, updated_at,
           feed_entries!inner ( title, link, author, published_at, subscriptions!inner ( title ) )`
        )
        .eq('user_id', user.id)
        .eq('feed_entries.user_id', user.id)
        .order('updated_at', { ascending: false })
        .order('entry_id', { ascending: true })
        .range(from, to) as unknown as Page<NoteRow>
    ),
    fetchAll('read entries', (from, to) =>
      supabase
        .from('read_states')
        .select(
          `read_at,
           feed_entries!inner ( title, link, published_at, subscriptions!inner ( title ) )`
        )
        .eq('user_id', user.id)
        .eq('feed_entries.user_id', user.id)
        .order('read_at', { ascending: false })
        .order('entry_id', { ascending: true })
        .range(from, to) as unknown as Page<ReadRow>
    ),
  ])

  return {
    version: EXPORT_VERSION,
    exported_at: now.toISOString(),
    account: { email: user.email ?? null },
    subscriptions: subscriptions.map((s) => ({
      title: s.title,
      feed_url: s.feed_url,
      site_url: s.site_url,
      created_at: s.created_at,
    })),
    notes: notes
      .filter((n) => n.feed_entries)
      .map((n) => ({
        body: n.body,
        created_at: n.created_at,
        updated_at: n.updated_at,
        entry: {
          title: n.feed_entries!.title,
          link: n.feed_entries!.link,
          author: n.feed_entries!.author ?? null,
          published_at: n.feed_entries!.published_at,
          source_title: n.feed_entries!.subscriptions?.title ?? '',
        },
      })),
    read_entries: reads
      .filter((r) => r.feed_entries)
      .map((r) => ({
        title: r.feed_entries!.title,
        link: r.feed_entries!.link,
        source_title: r.feed_entries!.subscriptions?.title ?? '',
        published_at: r.feed_entries!.published_at,
        read_at: r.read_at,
      })),
  }
}

// ─── Files ───────────────────────────────────────────────────────────────────

/** `YYYY-MM-DD` in UTC, for file names. */
export function exportDate(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function exportJson(data: ReaddoExport): string {
  return JSON.stringify(data, null, 2) + '\n'
}

/**
 * Make feed-supplied text safe as one line of inline Markdown: line breaks and
 * control characters become spaces, and every character that can start
 * formatting, a link, HTML or a heading marker is backslash-escaped.
 */
export function inlineMarkdown(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F\u0085\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_[\]<>#!|~&]/g, '\\$&')
}

/** An autolink for http(s) URLs; anything else is shown as escaped text. */
function markdownLink(raw: string): string {
  try {
    const url = new URL(raw.trim())
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      // href percent-encodes spaces, quotes and angle brackets, so it cannot end the autolink early.
      return `<${url.href}>`
    }
  } catch {
    // fall through
  }
  return inlineMarkdown(raw)
}

/**
 * If the body leaves a fenced code block open, return the fence that closes it,
 * so the next note's heading is not swallowed. The body itself is untouched.
 */
export function unclosedFence(body: string): string | null {
  let open: { char: string; length: number } | null = null
  for (const line of body.split(/\r\n|\r|\n/)) {
    const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (!m) continue
    const fence = m[1]
    if (!open) {
      // A backtick fence's info string may not contain backticks.
      if (fence[0] === '`' && m[2].includes('`')) continue
      open = { char: fence[0], length: fence.length }
    } else if (fence[0] === open.char && fence.length >= open.length && m[2].trim() === '') {
      open = null
    }
  }
  return open ? open.char.repeat(open.length) : null
}

/** One Markdown file of every note: a section per note, body verbatim. */
export function exportNotesMarkdown(data: ReaddoExport): string {
  const out: string[] = [`# Readdo notes`, '', `Exported ${data.exported_at}.`, '']
  if (data.notes.length === 0) out.push('No notes yet.', '')
  for (const note of data.notes) {
    const e = note.entry
    out.push(`## ${inlineMarkdown(e.title) || 'Untitled entry'}`, '')
    if (e.source_title) out.push(`- Source: ${inlineMarkdown(e.source_title)}`)
    if (e.author) out.push(`- Author: ${inlineMarkdown(e.author)}`)
    out.push(`- Published: ${e.published_at}`)
    out.push(`- Original: ${markdownLink(e.link)}`)
    out.push(`- Note updated: ${note.updated_at}`, '')
    out.push(note.body, '')
    const fence = unclosedFence(note.body)
    if (fence) out.push(fence, '')
  }
  return out.join('\n')
}
