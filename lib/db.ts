/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './supabase/types'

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
  opts: { subscriptionId?: string; unreadOnly?: boolean } = {}
): Promise<EntryWithReadState[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  // Fetch entries with subscription title and read state in one query
  let query = supabase
    .from('feed_entries')
    .select(`
      *,
      subscriptions!inner ( title ),
      read_states ( entry_id )
    `)
    .order('published_at', { ascending: true })
    .order('entry_key', { ascending: true })

  if (opts.subscriptionId) {
    query = query.eq('subscription_id', opts.subscriptionId)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const rows = (data ?? []).map((row: any) => ({
    ...row,
    subscription_title: row.subscriptions?.title ?? '',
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
      subscriptions!inner ( title ),
      read_states ( entry_id )
    `)
    .eq('id', id)
    .single()

  if (error) return null

  return {
    ...(data as any),
    subscription_title: (data as any).subscriptions?.title ?? '',
    is_read:
      Array.isArray((data as any).read_states) &&
      (data as any).read_states.length > 0,
    subscriptions: undefined,
    read_states: undefined,
  } as EntryWithReadState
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

/** Matches the database check: char_length(body) BETWEEN 1 AND 20000. */
export const NOTE_MAX_LENGTH = 20_000

/** Postgres counts characters (code points), not UTF-16 units like String.length. */
export function noteLength(body: string): number {
  return Array.from(body).length
}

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
