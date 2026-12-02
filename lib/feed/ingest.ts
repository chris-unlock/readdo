import 'server-only'
import { fetchFeedXml } from './fetch'
import { parseFeed } from './parse'
import { extractReadable } from './extract'
import type { Database } from '@/lib/supabase/types'

export type IngestedFeed = {
  title: string
  siteUrl: string | null
  entries: Database['public']['Tables']['feed_entries']['Insert'][]
}

const MAX_ENTRIES = 10

export async function ingestFeed(
  feedUrl: string,
  userId: string,
  subscriptionId: string
): Promise<IngestedFeed> {
  const xml = await fetchFeedXml(feedUrl)
  const { meta, entries } = parseFeed(xml)

  // Sort newest-first, take 10, then we'll insert in that order
  // (published_at ASC ordering happens at query time)
  const sorted = entries
    .slice()
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .slice(0, MAX_ENTRIES)

  const rows: Database['public']['Tables']['feed_entries']['Insert'][] =
    sorted.map((entry) => ({
      subscription_id: subscriptionId,
      user_id: userId,
      entry_key: entry.entryKey,
      title: entry.title,
      link: entry.link,
      author: entry.author,
      published_at: entry.publishedAt.toISOString(),
      raw_content: entry.rawContent as Database['public']['Tables']['feed_entries']['Insert']['raw_content'],
      content_readable: extractReadable(entry.rawHtml, entry.link),
    }))

  return {
    title: meta.title,
    siteUrl: meta.siteUrl,
    entries: rows,
  }
}
