import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { insertEntries } from '@/lib/db'
import { ingestFeed } from './ingest'

type Client = SupabaseClient<Database>
type SubRow = Database['public']['Tables']['subscriptions']['Row']
type SubUpdate = Database['public']['Tables']['subscriptions']['Update']

/** Refresh-all skips sources fetched (or attempted) more recently than this. */
export const REFRESH_SKIP_MS = 2 * 60 * 1000
/** Feeds fetched at the same time during refresh-all. */
export const REFRESH_CONCURRENCY = 4
/** Refresh-all starts no new fetch after this; one fetch is capped at 10 s by fetch.ts. */
export const REFRESH_BUDGET_MS = 40_000

const MAX_ERROR_LENGTH = 200
const SAVE_FAILED = 'Could not save new entries. Try again later.'

export type RefreshTarget = Pick<SubRow, 'id' | 'user_id' | 'feed_url'>

export type RefreshOutcome =
  | { ok: true; newEntries: number }
  | { ok: false; error: string }

export type RefreshAllResult = {
  newEntries: number
  refreshed: number
  failed: number
  /** Refreshed within the last 2 minutes, so not fetched again. */
  skipped: number
  /** Not reached before the time budget ran out; a second refresh picks them up. */
  deferred: number
}

export type FailingSubscription = Pick<SubRow, 'id' | 'title' | 'last_error' | 'last_error_at'>

function shortReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : ''
  const text = raw.replace(/\s+/g, ' ').trim() || 'Could not load this feed.'
  return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH - 1)}…` : text
}

async function countEntries(supabase: Client, subscriptionId: string): Promise<number> {
  const { count, error } = await supabase
    .from('feed_entries')
    .select('id', { count: 'exact', head: true })
    .eq('subscription_id', subscriptionId)
  if (error) throw new Error(error.message)
  return count ?? 0
}

async function existingEntryKeys(supabase: Client, subscriptionId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('feed_entries')
    .select('entry_key')
    .eq('subscription_id', subscriptionId)
  if (error) throw new Error(error.message)
  return new Set((data ?? []).map((r) => r.entry_key))
}

async function recordFailure(supabase: Client, subscriptionId: string, reason: string) {
  // Only the error columns change. Entries, read state and notes are untouched.
  await supabase
    .from('subscriptions')
    .update({ last_error: reason, last_error_at: new Date().toISOString() })
    .eq('id', subscriptionId)
}

/**
 * Fetch one subscription's feed and add entries it has not seen before.
 *
 * Existing entries are never updated or deleted: insertEntries ignores rows
 * whose (subscription_id, entry_key) already exists, so read state and notes
 * keep pointing at the same entry ids. On failure the reason is stored on the
 * subscription and nothing else changes.
 */
export async function refreshSubscription(
  supabase: Client,
  sub: RefreshTarget
): Promise<RefreshOutcome> {
  let feed: Awaited<ReturnType<typeof ingestFeed>>
  try {
    // Skip content extraction for entries already stored; it is the slow part
    // of a refresh and those rows would be ignored on insert anyway.
    const skipKeys = await existingEntryKeys(supabase, sub.id)
    feed = await ingestFeed(sub.feed_url, sub.user_id, sub.id, { skipKeys })
  } catch (err) {
    const reason = shortReason(err)
    await recordFailure(supabase, sub.id, reason)
    return { ok: false, error: reason }
  }

  let newEntries: number
  try {
    const before = await countEntries(supabase, sub.id)
    await insertEntries(supabase, feed.entries)
    newEntries = Math.max(0, (await countEntries(supabase, sub.id)) - before)
  } catch {
    await recordFailure(supabase, sub.id, SAVE_FAILED)
    return { ok: false, error: SAVE_FAILED }
  }

  const update: SubUpdate = {
    last_fetched_at: new Date().toISOString(),
    last_error: null,
    last_error_at: null,
  }
  if (feed.title) update.title = feed.title
  if (feed.siteUrl) update.site_url = feed.siteUrl
  await supabase.from('subscriptions').update(update).eq('id', sub.id)

  return { ok: true, newEntries }
}

/**
 * Look up one of the caller's subscriptions and refresh it, ignoring the
 * 2-minute skip. Returns null when the id is not the caller's (or not a
 * subscription at all), so the route can answer 404 without revealing which.
 */
export async function refreshOwnSubscription(
  supabase: Client,
  userId: string,
  subscriptionId: string
): Promise<RefreshOutcome | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, user_id, feed_url')
    .eq('id', subscriptionId)
    .eq('user_id', userId)
    .maybeSingle()
  // 22P02: malformed uuid. Treat like any other id that is not yours.
  if (error && error.code !== '22P02') throw new Error(error.message)
  if (!data) return null
  return refreshSubscription(supabase, data)
}

function lastAttempt(sub: Pick<SubRow, 'last_fetched_at' | 'last_error_at'>): number {
  const times = [sub.last_fetched_at, sub.last_error_at]
    .filter((t): t is string => Boolean(t))
    .map((t) => Date.parse(t))
  return times.length ? Math.max(...times) : 0
}

/** Refresh every subscription the caller owns that was not tried in the last 2 minutes. */
export async function refreshAllSubscriptions(
  supabase: Client,
  userId: string,
  opts: { now?: number; budgetMs?: number } = {}
): Promise<RefreshAllResult> {
  const startedAt = opts.now ?? Date.now()
  const budget = opts.budgetMs ?? REFRESH_BUDGET_MS

  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, user_id, feed_url, last_fetched_at, last_error_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)

  const subs = data ?? []
  const due = subs.filter((s) => startedAt - lastAttempt(s) >= REFRESH_SKIP_MS)
  const result: RefreshAllResult = {
    newEntries: 0,
    refreshed: 0,
    failed: 0,
    skipped: subs.length - due.length,
    deferred: 0,
  }

  let next = 0
  async function worker() {
    while (next < due.length) {
      if (Date.now() - startedAt > budget) return
      const sub = due[next++]
      const outcome = await refreshSubscription(supabase, sub)
      if (outcome.ok) {
        result.refreshed++
        result.newEntries += outcome.newEntries
      } else {
        result.failed++
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(REFRESH_CONCURRENCY, due.length) }, () => worker())
  )
  result.deferred = due.length - next
  return result
}

/** The caller's sources whose last refresh failed, for the queue notice. */
export async function getFailingSubscriptions(supabase: Client): Promise<FailingSubscription[]> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, title, last_error, last_error_at')
    .not('last_error', 'is', null)
    .order('title', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}
