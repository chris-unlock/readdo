/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './supabase/types'
import { displaySourceTitle } from './source-title'
import { DEFAULT_SORT, type SortOrder } from './sort'

type Client = SupabaseClient<Database>

// ─── Subscriptions ───────────────────────────────────────────────────────────

export async function getSubscriptions(supabase: Client) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}

export async function createSubscription(
  supabase: Client,
  params: { feedUrl: string; title: string; siteUrl?: string | null }
) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      user_id: user.id,
      feed_url: params.feedUrl,
      title: params.title,
      site_url: params.siteUrl ?? null,
    } as any)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as Database['public']['Tables']['subscriptions']['Row']
}

export async function deleteSubscription(supabase: Client, id: string) {
  const { error } = await supabase
    .from('subscriptions')
    .delete()
    .eq('id', id)

  if (error) throw new Error(error.message)
}

// ─── Entries ─────────────────────────────────────────────────────────────────

export type EntryWithReadState = Database['public']['Tables']['feed_entries']['Row'] & {
  is_read: boolean
  subscription_title: string
}

export async function getEntries(
  supabase: Client,
  opts: { subscriptionId?: string; unreadOnly?: boolean; order?: SortOrder } = {}
): Promise<EntryWithReadState[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  // REQ-Q-3: published_at, then id as a stable tie-break, reversed together.
  const ascending = (opts.order ?? DEFAULT_SORT) === 'oldest'

  // Fetch entries with subscription title and read state in one query
  let query = supabase
    .from('feed_entries')
    .select(`
      *,
      subscriptions!inner ( title, site_url, feed_url ),
      read_states ( entry_id )
    `)
    .order('published_at', { ascending })
    .order('id', { ascending })

  if (opts.subscriptionId) {
    query = query.eq('subscription_id', opts.subscriptionId)
  }
  // Filter unread in the database (anti-join on read_states). Filtering after
  // the fetch would hide unread entries once the library passes PostgREST's
  // 1,000-row response cap.
  if (opts.unreadOnly) {
    query = query.is('read_states', null)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const rows = (data ?? []).map((row: any) => ({
    ...row,
    subscription_title: displaySourceTitle(row.subscriptions?.title ?? '', row.subscriptions?.site_url, row.subscriptions?.feed_url),
    is_read: Array.isArray(row.read_states) && row.read_states.length > 0,
    // remove joined tables from the flat object
    subscriptions: undefined,
    read_states: undefined,
  })) as EntryWithReadState[]

  if (opts.unreadOnly) return rows.filter((r) => !r.is_read)
  return rows
}

export async function getEntry(
  supabase: Client,
  id: string
): Promise<EntryWithReadState | null> {
  const { data, error } = await supabase
    .from('feed_entries')
    .select(`
      *,
      subscriptions!inner ( title, site_url, feed_url ),
      read_states ( entry_id )
    `)
    .eq('id', id)
    .single()

  if (error) return null

  return {
    ...(data as any),
    subscription_title: displaySourceTitle((data as any).subscriptions?.title ?? '', (data as any).subscriptions?.site_url, (data as any).subscriptions?.feed_url),
    is_read:
      Array.isArray((data as any).read_states) &&
      (data as any).read_states.length > 0,
    subscriptions: undefined,
    read_states: undefined,
  } as EntryWithReadState
}

// ─── Unread counts for the source list ──────────────────────────────────────

/** Unread entries per subscription id, counted in the database (anti-join), paged past 1,000 rows. */
export async function getUnreadCounts(supabase: Client): Promise<Record<string, number>> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const counts: Record<string, number> = {}
  const page = 1000
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('feed_entries')
      .select('id, subscription_id, read_states ( entry_id )')
      .eq('user_id', user.id)
      .is('read_states', null)
      .order('id', { ascending: true })
      .range(from, from + page - 1)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      counts[row.subscription_id] = (counts[row.subscription_id] ?? 0) + 1
    }
    if (!data || data.length < page) break
  }
  return counts
}

// ─── Next / previous entry (REQ-KB-2, REQ-NEXT-1) ────────────────────────────

/** The queue (unread only) or one source (read and unread), as the reader sees them. */
export type OrderedList = { kind: 'queue' } | { kind: 'source'; subscriptionId: string }

export type AdjacentEntryIds = { previousId: string | null; nextId: string | null }

/**
 * Finds the entries either side of `entryId` in a list shown in `order`
 * (published_at, then id, as in getEntries). Only the caller's own entries are
 * considered, the starting entry included: another user's entry id returns no
 * neighbours. Keyset queries, so this stays cheap for long lists.
 */
export async function getAdjacentEntryIds(
  supabase: Client,
  entryId: string,
  opts: { list: OrderedList; order?: SortOrder }
): Promise<AdjacentEntryIds> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: current, error } = await supabase
    .from('feed_entries')
    .select('id, published_at, subscription_id')
    .eq('user_id', user.id)
    .eq('id', entryId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!current) return { previousId: null, nextId: null }
  if (opts.list.kind === 'source' && current.subscription_id !== opts.list.subscriptionId) {
    return { previousId: null, nextId: null }
  }

  const newestFirst = (opts.order ?? DEFAULT_SORT) === 'newest'
  // "Later in the list" is older when newest first, newer when oldest first.
  const [nextId, previousId] = await Promise.all([
    neighbourId(supabase, user.id, current, opts.list, newestFirst ? 'before' : 'after'),
    neighbourId(supabase, user.id, current, opts.list, newestFirst ? 'after' : 'before'),
  ])
  return { previousId, nextId }
}

/** The next unread entry after `entryId` in the queue's order, or null when none is left. */
export async function getNextUnreadEntryId(
  supabase: Client,
  entryId: string,
  order?: SortOrder
): Promise<string | null> {
  const { nextId } = await getAdjacentEntryIds(supabase, entryId, {
    list: { kind: 'queue' },
    order,
  })
  if (nextId) return nextId
  // Nothing after this entry: go back to the top of the queue, so "finish"
  // only appears when no other unread entry is left anywhere.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  // Only for the caller's own entry: another user's id gets nothing.
  const { data: own, error: ownError } = await supabase
    .from('feed_entries')
    .select('id')
    .eq('user_id', user.id)
    .eq('id', entryId)
    .maybeSingle()
  if (ownError) throw new Error(ownError.message)
  if (!own) return null
  const ascending = (order ?? DEFAULT_SORT) === 'oldest'
  const { data, error } = await supabase
    .from('feed_entries')
    .select('id, read_states ( entry_id )')
    .eq('user_id', user.id)
    .is('read_states', null)
    .neq('id', entryId)
    .order('published_at', { ascending })
    .order('id', { ascending })
    .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.id ?? null
}

/** Neighbours by position in a list that is already loaded (Read page lists). */
export function adjacentInList(ids: string[], entryId: string): AdjacentEntryIds {
  const i = ids.indexOf(entryId)
  if (i < 0) return { previousId: null, nextId: null }
  return { previousId: ids[i - 1] ?? null, nextId: ids[i + 1] ?? null }
}

/** The closest entry strictly before or after `current` by (published_at, id). */
async function neighbourId(
  supabase: Client,
  userId: string,
  current: { id: string; published_at: string; subscription_id: string },
  list: OrderedList,
  side: 'before' | 'after'
): Promise<string | null> {
  const op = side === 'before' ? 'lt' : 'gt'
  const ascending = side === 'after'
  // Values are quoted: timestamps contain ':' and '+', reserved in or() syntax.
  // Both come from the row just read from the database, not from the URL.
  const at = `"${current.published_at}"`
  const id = `"${current.id}"`
  const beyond = `published_at.${op}.${at},and(published_at.eq.${at},id.${op}.${id})`

  // Two literal select strings (not a ternary) so the Supabase type parser can
  // read each one.
  const { data, error } =
    list.kind === 'queue'
      ? await supabase
          .from('feed_entries')
          .select('id, read_states ( entry_id )')
          .eq('user_id', userId)
          // Same database anti-join as getEntries' unread filter.
          .is('read_states', null)
          .or(beyond)
          .order('published_at', { ascending })
          .order('id', { ascending })
          .limit(1)
      : await supabase
          .from('feed_entries')
          .select('id')
          .eq('user_id', userId)
          .eq('subscription_id', list.subscriptionId)
          .or(beyond)
          .order('published_at', { ascending })
          .order('id', { ascending })
          .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.id ?? null
}

export async function insertEntries(
  supabase: Client,
  entries: Database['public']['Tables']['feed_entries']['Insert'][]
) {
  if (entries.length === 0) return

  const { error } = await supabase
    .from('feed_entries')
    .upsert(entries as any, { onConflict: 'subscription_id,entry_key', ignoreDuplicates: true })

  if (error) throw new Error(error.message)
}

// ─── Read states ─────────────────────────────────────────────────────────────

export async function upsertReadState(supabase: Client, entryId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase
    .from('read_states')
    .upsert({ user_id: user.id, entry_id: entryId } as any)

  if (error) throw new Error(error.message)
}

export const MARK_ALL_READ_LIMIT = 500

export type MarkAllReadTarget = { entryIds: string[] } | { subscriptionId: string }

const ID_LOOKUP_CHUNK = 100 // keeps the `id=in.(…)` query string short
const PAGE_SIZE = 1000 // PostgREST default max rows per request
const INSERT_CHUNK = 500

/**
 * Marks the caller's own entries read (REQ-Q-1, REQ-Q-2). The read_states RLS
 * policy only checks user_id, so entry ownership is enforced here: ids are
 * first selected from feed_entries filtered to the caller, and only those get
 * read states. Already-read entries are left untouched (their read_at stays).
 * Returns the number of entries newly marked read.
 */
export async function markEntriesRead(
  supabase: Client,
  target: MarkAllReadTarget
): Promise<number> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const ownIds: string[] = []
  if ('entryIds' in target) {
    const requested = [...new Set(target.entryIds)]
    for (let i = 0; i < requested.length; i += ID_LOOKUP_CHUNK) {
      const { data, error } = await supabase
        .from('feed_entries')
        .select('id')
        .eq('user_id', user.id)
        .in('id', requested.slice(i, i + ID_LOOKUP_CHUNK))
      if (error) throw new Error(error.message)
      for (const row of data ?? []) ownIds.push(row.id)
    }
  } else {
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from('feed_entries')
        .select('id')
        .eq('user_id', user.id)
        .eq('subscription_id', target.subscriptionId)
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      if (error) throw new Error(error.message)
      for (const row of data ?? []) ownIds.push(row.id)
      if (!data || data.length < PAGE_SIZE) break
    }
  }

  let marked = 0
  for (let i = 0; i < ownIds.length; i += INSERT_CHUNK) {
    const rows = ownIds
      .slice(i, i + INSERT_CHUNK)
      .map((entryId) => ({ user_id: user.id, entry_id: entryId }))
    const { data, error } = await supabase
      .from('read_states')
      .upsert(rows, { onConflict: 'user_id,entry_id', ignoreDuplicates: true })
      .select('entry_id')
    if (error) throw new Error(error.message)
    marked += data?.length ?? 0
  }
  return marked
}

export async function deleteReadState(supabase: Client, entryId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase
    .from('read_states')
    .delete()
    .eq('user_id', user.id)
    .eq('entry_id', entryId)

  if (error) throw new Error(error.message)
}

// ─── Notes ───────────────────────────────────────────────────────────────────

export type Note = { body: string; updated_at: string }

export async function getNote(supabase: Client, entryId: string): Promise<Note | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('notes')
    .select('body, updated_at')
    .eq('user_id', user.id)
    .eq('entry_id', entryId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}

/** Saves the note exactly as given. Returns the new updated_at timestamp. */
export async function upsertNote(
  supabase: Client,
  entryId: string,
  body: string
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const updatedAt = new Date().toISOString()
  // created_at is not in the payload, so an update keeps the original value.
  const { error } = await supabase
    .from('notes')
    .upsert(
      { user_id: user.id, entry_id: entryId, body, updated_at: updatedAt },
      { onConflict: 'user_id,entry_id' }
    )

  if (error) throw new Error(error.message)
  return updatedAt
}

export async function deleteNote(supabase: Client, entryId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase
    .from('notes')
    .delete()
    .eq('user_id', user.id)
    .eq('entry_id', entryId)

  if (error) throw new Error(error.message)
}

// ─── Read list and notes list ────────────────────────────────────────────────

export type ListedEntry = EntryWithReadState & {
  has_note: boolean
  /** When the entry was marked read (read list) or the note last changed (notes list). */
  sort_at: string
}

type JoinedEntryRow = Database['public']['Tables']['feed_entries']['Row'] & {
  subscriptions?: { title?: string; site_url?: string | null; feed_url?: string | null } | null
  read_states?: unknown[] | null
  notes?: unknown[] | null
}

function toListedEntry(row: JoinedEntryRow, sortAt: string): ListedEntry {
  const { subscriptions, read_states, notes, ...entry } = row
  return {
    ...entry,
    subscription_title: displaySourceTitle(subscriptions?.title ?? '', subscriptions?.site_url, subscriptions?.feed_url),
    is_read: Array.isArray(read_states) && read_states.length > 0,
    has_note: Array.isArray(notes) && notes.length > 0,
    sort_at: sortAt,
  }
}

/** Newest first by the given time, then by entry key so the order is deterministic. */
function newestFirst(a: ListedEntry, b: ListedEntry): number {
  if (a.sort_at !== b.sort_at) return a.sort_at < b.sort_at ? 1 : -1
  return a.entry_key < b.entry_key ? -1 : a.entry_key > b.entry_key ? 1 : 0
}

/** Entries the user has read, most recently read first. */
export async function getReadEntries(supabase: Client): Promise<ListedEntry[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('read_states')
    .select(
      `read_at,
       feed_entries!inner ( *, subscriptions!inner ( title, site_url, feed_url ), notes ( entry_id ) )`
    )
    .eq('user_id', user.id)

  if (error) throw new Error(error.message)

  return (data ?? [])
    .map((row: any) => toListedEntry({ ...row.feed_entries, read_states: [1] }, row.read_at))
    .sort(newestFirst)
}

/** Entries that have a note (read or unread), most recently edited note first. */
export async function getEntriesWithNotes(supabase: Client): Promise<ListedEntry[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('notes')
    .select(
      `updated_at,
       feed_entries!inner ( *, subscriptions!inner ( title, site_url, feed_url ), read_states ( entry_id ) )`
    )
    .eq('user_id', user.id)

  if (error) throw new Error(error.message)

  return (data ?? [])
    .map((row: any) => toListedEntry({ ...row.feed_entries, notes: [1] }, row.updated_at))
    .sort(newestFirst)
}

/** Number of the user's notes on each subscription's entries. Used to warn before unsubscribing. */
export async function getNoteCountsBySubscription(
  supabase: Client
): Promise<Record<string, number>> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('notes')
    .select('entry_id, feed_entries!inner ( subscription_id )')
    .eq('user_id', user.id)

  if (error) throw new Error(error.message)

  const counts: Record<string, number> = {}
  for (const row of (data ?? []) as any[]) {
    const subscriptionId = row.feed_entries?.subscription_id
    if (subscriptionId) counts[subscriptionId] = (counts[subscriptionId] ?? 0) + 1
  }
  return counts
}
