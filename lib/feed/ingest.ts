import 'server-only'
import { fetchFeedXml } from './fetch'
import { parseFeed } from './parse'
import { extractReadable } from './extract'
import type { Database } from '@/lib/supabase/types'

type EntryInsert = Database['public']['Tables']['feed_entries']['Insert']

export type IngestedFeed = {
  title: string
  siteUrl: string | null
  entries: EntryInsert[]
}

/** A parsed feed whose rows can be bound to a subscription once it exists. */
export type PreparedFeed = {
  title: string
  siteUrl: string | null
  toRows: (userId: string, subscriptionId: string) => EntryInsert[]
}

const MAX_ENTRIES = 10

/**
 * Parse feed XML into the newest MAX_ENTRIES rows. Throws on malformed XML,
 * so callers can parse before writing anything to the database.
 */
export function prepareFeed(xml: string, opts: { skipKeys?: Set<string> } = {}): PreparedFeed {
  const { meta, entries } = parseFeed(xml)

  // Newest first, keep 10. Display order is applied at query time.
  const sorted = entries
    .slice()
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, MAX_ENTRIES)

  // Readability runs once per entry, not once per toRows() call, and not at all
  // for entries already stored (refresh would discard them anyway).
  const base = sorted.filter((entry) => !opts.skipKeys?.has(entry.entryKey)).map((entry) => ({
    entry_key: entry.entryKey,
    title: entry.title,
    link: entry.link,
    author: entry.author,
    published_at: entry.publishedAt.toISOString(),
    raw_content: entry.rawContent as EntryInsert['raw_content'],
    content_readable: extractReadable(entry.rawHtml, entry.link),
  }))

  return {
    title: meta.title,
    siteUrl: meta.siteUrl,
    toRows: (userId, subscriptionId) =>
      base.map((row) => ({ ...row, user_id: userId, subscription_id: subscriptionId })),
  }
}

/** Fetch a known feed URL and build rows for an existing subscription (used by refresh). */
export async function ingestFeed(
  feedUrl: string,
  userId: string,
  subscriptionId: string,
  opts: { skipKeys?: Set<string> } = {}
): Promise<IngestedFeed> {
  const xml = await fetchFeedXml(feedUrl)
  const prepared = prepareFeed(xml, opts)
  return {
    title: prepared.title,
    siteUrl: prepared.siteUrl,
    entries: prepared.toRows(userId, subscriptionId),
  }
}
