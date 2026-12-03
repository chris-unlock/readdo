import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { insertEntries } from '@/lib/db'
import { resolveFeed } from './discover'
import { prepareFeed, type PreparedFeed } from './ingest'

type Client = SupabaseClient<Database>
type SubRow = Database['public']['Tables']['subscriptions']['Row']

export type SubscribeOutcome =
  | { ok: true; subscription: SubRow; entryCount: number }
  | { ok: false; status: 400 | 409 | 500; error: string }

const ALREADY_SUBSCRIBED = 'You are already subscribed to this feed.'

/**
 * Subscribe the signed-in user to a feed: resolve and fetch it, parse it, then
 * create the subscription and its first batch of entries.
 *
 * Nothing is written until the feed has been fetched and parsed, so a bad URL
 * leaves no row behind. Shared by the add-feed form and OPML import.
 */
export async function subscribeToFeed(
  supabase: Client,
  userId: string,
  inputUrl: string,
  opts: { discover?: boolean } = {}
): Promise<SubscribeOutcome> {
  let feedUrl: string
  let prepared: PreparedFeed
  try {
    const resolved = await resolveFeed(inputUrl, { discover: opts.discover ?? true })
    feedUrl = resolved.feedUrl
    prepared = prepareFeed(resolved.xml)
  } catch (err) {
    return {
      ok: false,
      status: 400,
      error: err instanceof Error ? err.message : 'Could not load that feed. Check the URL and try again.',
    }
  }

  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      user_id: userId,
      feed_url: feedUrl,
      title: prepared.title || feedUrl,
      site_url: prepared.siteUrl,
      last_fetched_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error || !data) {
    if (error?.code === '23505') return { ok: false, status: 409, error: ALREADY_SUBSCRIBED }
    return { ok: false, status: 500, error: error?.message ?? 'Could not save the subscription.' }
  }

  const rows = prepared.toRows(userId, data.id)
  try {
    await insertEntries(supabase, rows)
  } catch (err) {
    // Do not leave a subscription with no entries behind.
    await supabase.from('subscriptions').delete().eq('id', data.id)
    return { ok: false, status: 500, error: err instanceof Error ? err.message : 'Could not save entries.' }
  }

  return { ok: true, subscription: data, entryCount: rows.length }
}
