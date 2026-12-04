import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

// REQ-KB-2 / REQ-NEXT-1: next / previous entry lookups take an entry id from
// the URL. Against the LOCAL Docker stack only, this proves they never return
// (or start from) another user's entry. Same switches and host guard as
// tests/read-all-db.test.ts; it never reads .env.local.
//
//   READDO_TEST_SUPABASE_URL        e.g. http://127.0.0.1:54321
//   READDO_TEST_PUBLISHABLE_KEY     local publishable (anon) key
//   READDO_TEST_SERVICE_ROLE_KEY    local service-role key

const url = process.env.READDO_TEST_SUPABASE_URL
const publishableKey = process.env.READDO_TEST_PUBLISHABLE_KEY
const serviceKey = process.env.READDO_TEST_SERVICE_ROLE_KEY
const enabled = Boolean(url && publishableKey && serviceKey)
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

import { getAdjacentEntryIds, getNextUnreadEntryId } from '@/lib/db'

type TestUser = {
  id: string
  client: SupabaseClient
  subscriptionId: string
  /** Oldest first: entryIds[0] is January 1. */
  entryIds: string[]
}

describe.skipIf(!enabled)('next / previous entry ownership (local stack)', () => {
  let admin: SupabaseClient
  let a: TestUser
  let b: TestUser
  const createdUserIds: string[] = []

  async function createUser(label: string): Promise<TestUser> {
    const email = `readdo-test-${label}-${randomUUID()}@example.invalid`
    const password = randomUUID()
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`)
    createdUserIds.push(data.user.id)

    const client = createClient(url!, publishableKey!, noSession)
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw new Error(`could not sign in test user: ${signIn.error.message}`)

    const sub = await admin
      .from('subscriptions')
      .insert({ user_id: data.user.id, feed_url: `https://example.invalid/${label}`, title: label })
      .select('id')
      .single()
    if (sub.error) throw new Error(sub.error.message)

    // Both users get entries on the same days, so a missing user filter would
    // put the other user's entries between one's own.
    const ids: string[] = []
    for (const n of [1, 2, 3, 4]) {
      const entry = await admin
        .from('feed_entries')
        .insert({
          subscription_id: sub.data.id,
          user_id: data.user.id,
          entry_key: `${label}-${n}`,
          title: `${label} entry ${n}`,
          link: `https://example.invalid/${label}/${n}`,
          published_at: new Date(Date.UTC(2026, 0, n)).toISOString(),
        })
        .select('id')
        .single()
      if (entry.error) throw new Error(entry.error.message)
      ids.push(entry.data.id)
    }
    return { id: data.user.id, client, subscriptionId: sub.data.id, entryIds: ids }
  }

  beforeAll(async () => {
    const host = new URL(url!).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`Refusing to run: ${host} is not the local Supabase stack.`)
    }
    admin = createClient(url!, serviceKey!, noSession)
    a = await createUser('a')
    b = await createUser('b')
    // B has read entry 2 (January 2).
    const read = await admin.from('read_states').insert({ user_id: b.id, entry_id: b.entryIds[1] })
    if (read.error) throw new Error(read.error.message)
  }, 60_000)

  afterAll(async () => {
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id)
  }, 60_000)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const as = (user: TestUser) => user.client as any
  const none = { previousId: null, nextId: null }

  it('B naming A’s entry id gets no neighbours and no next unread', async () => {
    for (const order of ['newest', 'oldest'] as const) {
      expect(
        await getAdjacentEntryIds(as(b), a.entryIds[2], { list: { kind: 'queue' }, order })
      ).toEqual(none)
      expect(
        await getAdjacentEntryIds(as(b), a.entryIds[2], {
          list: { kind: 'source', subscriptionId: a.subscriptionId },
          order,
        })
      ).toEqual(none)
      expect(await getNextUnreadEntryId(as(b), a.entryIds[2], order)).toBeNull()
    }
  })

  it('B’s own entry inside A’s source id gets no neighbours', async () => {
    expect(
      await getAdjacentEntryIds(as(b), b.entryIds[2], {
        list: { kind: 'source', subscriptionId: a.subscriptionId },
      })
    ).toEqual(none)
  })

  it('queue neighbours are B’s own unread entries, skipping the read one, in both orders', async () => {
    // Newest first: 4, 3, (2 read), 1.
    expect(
      await getAdjacentEntryIds(as(b), b.entryIds[2], { list: { kind: 'queue' }, order: 'newest' })
    ).toEqual({ previousId: b.entryIds[3], nextId: b.entryIds[0] })
    // Oldest first: 1, (2 read), 3, 4.
    expect(
      await getAdjacentEntryIds(as(b), b.entryIds[2], { list: { kind: 'queue' }, order: 'oldest' })
    ).toEqual({ previousId: b.entryIds[0], nextId: b.entryIds[3] })
    // At the end of the list, next unread wraps to the top of the queue.
    expect(await getNextUnreadEntryId(as(b), b.entryIds[0], 'newest')).toBe(b.entryIds[3])
    expect(await getNextUnreadEntryId(as(b), b.entryIds[3], 'oldest')).toBe(b.entryIds[0])
  })

  it('source neighbours include read entries and only B’s own', async () => {
    expect(
      await getAdjacentEntryIds(as(b), b.entryIds[2], {
        list: { kind: 'source', subscriptionId: b.subscriptionId },
        order: 'newest',
      })
    ).toEqual({ previousId: b.entryIds[3], nextId: b.entryIds[1] })
  })

  it('A’s neighbours are unaffected by B’s read state', async () => {
    expect(
      await getAdjacentEntryIds(as(a), a.entryIds[2], { list: { kind: 'queue' }, order: 'newest' })
    ).toEqual({ previousId: a.entryIds[3], nextId: a.entryIds[1] })
  })
})
