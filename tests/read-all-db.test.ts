import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

// REQ-Q-1/2: "mark all read" against the LOCAL Docker stack only, through the
// real route handler with each user's own session. The read_states RLS policy
// only checks user_id, so this proves the route never writes read states for
// entries the caller does not own. Same switches and host guard as
// tests/db-ownership.test.ts; it never reads .env.local.
//
//   READDO_TEST_SUPABASE_URL        e.g. http://127.0.0.1:54321
//   READDO_TEST_PUBLISHABLE_KEY     local publishable (anon) key
//   READDO_TEST_SERVICE_ROLE_KEY    local service-role key

const url = process.env.READDO_TEST_SUPABASE_URL
const publishableKey = process.env.READDO_TEST_PUBLISHABLE_KEY
const serviceKey = process.env.READDO_TEST_SERVICE_ROLE_KEY
const enabled = Boolean(url && publishableKey && serviceKey)

const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

// The route's server client is replaced by whichever test user is "signed in".
const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))

import { POST } from '@/app/api/entries/read-all/route'
import { getEntries, getReadEntries, markEntriesRead } from '@/lib/db'

type TestUser = {
  id: string
  client: SupabaseClient
  subscriptionId: string
  entryIds: string[]
}

describe.skipIf(!enabled)('mark all read ownership (local stack)', () => {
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

    const entries = await admin
      .from('feed_entries')
      .insert(
        [1, 2, 3].map((n) => ({
          subscription_id: sub.data.id,
          user_id: data.user.id,
          entry_key: `${label}-${n}`,
          title: `${label} entry ${n}`,
          link: `https://example.invalid/${label}/${n}`,
          published_at: new Date(Date.UTC(2026, 0, n)).toISOString(),
        }))
      )
      .select('id')
    if (entries.error) throw new Error(entries.error.message)

    return {
      id: data.user.id,
      client,
      subscriptionId: sub.data.id,
      entryIds: entries.data.map((e) => e.id),
    }
  }

  beforeAll(async () => {
    const host = new URL(url!).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`Refusing to run: ${host} is not the local Supabase stack.`)
    }
    admin = createClient(url!, serviceKey!, noSession)
    a = await createUser('a')
    b = await createUser('b')
  }, 60_000)

  afterAll(async () => {
    // Deleting the users cascades to their sources, entries and read states.
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id)
  }, 60_000)

  async function postAs(user: TestUser, body: unknown) {
    session.client = user.client
    const res = await POST(
      new Request('http://localhost/api/entries/read-all', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    )
    return { status: res.status, json: (await res.json()) as { marked?: number } }
  }

  /** Read states on A's entries, by anyone. Must stay empty until A acts. */
  async function readStatesOnEntriesOfA() {
    const { data, error } = await admin
      .from('read_states')
      .select('user_id, entry_id, read_at')
      .in('entry_id', a.entryIds)
    if (error) throw new Error(error.message)
    return data
  }

  it('user B cannot mark user A’s entries by naming their ids', async () => {
    const res = await postAs(b, { entryIds: a.entryIds })
    expect(res).toEqual({ status: 200, json: { marked: 0 } })
    expect(await readStatesOnEntriesOfA()).toEqual([])
  })

  it('a mixed list marks only the caller’s own entries', async () => {
    const res = await postAs(b, { entryIds: [a.entryIds[0], b.entryIds[0]] })
    expect(res).toEqual({ status: 200, json: { marked: 1 } })
    expect(await readStatesOnEntriesOfA()).toEqual([])
    const { data } = await admin.from('read_states').select('user_id, entry_id').eq('user_id', b.id)
    expect(data).toEqual([{ user_id: b.id, entry_id: b.entryIds[0] }])
  })

  it('user B cannot mark user A’s source by its subscription id', async () => {
    const res = await postAs(b, { subscriptionId: a.subscriptionId })
    expect(res.status).toBe(404)
    // The data layer holds on its own too, without the route's 404 check.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await markEntriesRead(b.client as any, { subscriptionId: a.subscriptionId })).toBe(0)
    expect(await readStatesOnEntriesOfA()).toEqual([])
  })

  it('control: A marks the shown entries, then the rest of the source', async () => {
    const shown = await postAs(a, { entryIds: a.entryIds.slice(0, 2) })
    expect(shown).toEqual({ status: 200, json: { marked: 2 } })

    const before = await readStatesOnEntriesOfA()
    const source = await postAs(a, { subscriptionId: a.subscriptionId })
    expect(source).toEqual({ status: 200, json: { marked: 1 } })

    const after = await readStatesOnEntriesOfA()
    expect(after).toHaveLength(3)
    expect(after.every((r) => r.user_id === a.id)).toBe(true)
    // Already-read entries keep their original read time.
    for (const row of before) {
      expect(after.find((r) => r.entry_id === row.entry_id)?.read_at).toBe(row.read_at)
    }
  })

  it('repeating mark all read changes nothing, and entries stay on the Read page', async () => {
    const before = await readStatesOnEntriesOfA()
    expect(await postAs(a, { subscriptionId: a.subscriptionId })).toEqual({
      status: 200,
      json: { marked: 0 },
    })
    expect(await readStatesOnEntriesOfA()).toEqual(before)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const read = await getReadEntries(a.client as any)
    expect(read.map((e) => e.id).sort()).toEqual([...a.entryIds].sort())
  })

  it('the unread query filters read entries in the database, in both orders', async () => {
    // B has read entry 1 only. Unread must be entries 3 and 2 (newest first),
    // never A's entries. This proves the anti-join query works in PostgREST;
    // it does not exercise the 1,000-row cap it exists for.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newest = await getEntries(b.client as any, { unreadOnly: true })
    expect(newest.map((e) => e.id)).toEqual([b.entryIds[2], b.entryIds[1]])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const oldest = await getEntries(b.client as any, { unreadOnly: true, order: 'oldest' })
    expect(oldest.map((e) => e.id)).toEqual([b.entryIds[1], b.entryIds[2]])
    expect(newest.every((e) => !e.is_read)).toBe(true)
  })

  it('B’s own read state and A’s entries are still separate after everything', async () => {
    const { data } = await admin.from('read_states').select('entry_id').eq('user_id', b.id)
    expect(data).toEqual([{ entry_id: b.entryIds[0] }])
  })
})
