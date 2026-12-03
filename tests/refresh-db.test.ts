import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

// Refresh against the LOCAL Docker stack only (same rules as db-ownership.test.ts):
// skipped unless the three READDO_TEST_* variables are set, and refuses any host
// other than localhost. The network fetch is mocked; nothing goes to the internet.
//
//   READDO_TEST_SUPABASE_URL        e.g. http://127.0.0.1:54321
//   READDO_TEST_PUBLISHABLE_KEY     local publishable (anon) key
//   READDO_TEST_SERVICE_ROLE_KEY    local service-role key

const url = process.env.READDO_TEST_SUPABASE_URL
const publishableKey = process.env.READDO_TEST_PUBLISHABLE_KEY
const serviceKey = process.env.READDO_TEST_SERVICE_ROLE_KEY
const enabled = Boolean(url && publishableKey && serviceKey)
const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

const fetchFeedXml = vi.hoisted(() => vi.fn<(url: string) => Promise<string>>())
vi.mock('@/lib/feed/fetch', () => ({ fetchFeedXml }))

// The route handlers get whichever signed-in client the test chooses.
const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))

import { POST as refreshOne } from '@/app/api/subscriptions/[id]/refresh/route'
import { POST as refreshAll } from '@/app/api/refresh/route'

type Item = { guid: string; title: string; date: string }

function rss(items: Item[]): string {
  const body = items
    .map(
      (i) => `<item>
        <guid>${i.guid}</guid>
        <title>${i.title}</title>
        <link>https://example.invalid/posts/${i.guid}</link>
        <pubDate>${new Date(i.date).toUTCString()}</pubDate>
        <description>&lt;p&gt;${i.title} body text.&lt;/p&gt;</description>
      </item>`
    )
    .join('')
  return `<?xml version="1.0"?><rss version="2.0"><channel>
    <title>Test Feed</title><link>https://example.invalid/</link>${body}
  </channel></rss>`
}

const ONE = { guid: 'post-1', title: 'Post one', date: '2026-11-01T10:00:00Z' }
const TWO = { guid: 'post-2', title: 'Post two', date: '2026-11-02T10:00:00Z' }
const THREE = { guid: 'post-3', title: 'Post three', date: '2026-11-03T10:00:00Z' }

type TestUser = { id: string; client: SupabaseClient; subscriptionId: string; feedUrl: string }

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (id: string, as: SupabaseClient) => {
  session.client = as
  return refreshOne(new Request(`http://localhost/api/subscriptions/${id}/refresh`, { method: 'POST' }), ctx(id))
}

describe.skipIf(!enabled)('refresh (local stack)', () => {
  let admin: SupabaseClient
  let a: TestUser
  let b: TestUser
  const createdUserIds: string[] = []

  async function createUser(label: string): Promise<TestUser> {
    const email = `readdo-test-refresh-${label}-${randomUUID()}@example.invalid`
    const password = randomUUID()
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`)
    createdUserIds.push(data.user.id)

    const client = createClient(url!, publishableKey!, noSession)
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw new Error(`could not sign in test user: ${signIn.error.message}`)

    const feedUrl = `https://example.invalid/${label}/feed.xml`
    const sub = await admin
      .from('subscriptions')
      .insert({ user_id: data.user.id, feed_url: feedUrl, title: label })
      .select('id')
      .single()
    if (sub.error) throw new Error(sub.error.message)
    return { id: data.user.id, client, subscriptionId: sub.data.id, feedUrl }
  }

  const entriesOfA = async () => {
    const { data, error } = await admin
      .from('feed_entries')
      .select('id, entry_key')
      .eq('subscription_id', a.subscriptionId)
      .order('entry_key')
    if (error) throw new Error(error.message)
    return data
  }
  const subOfA = async () =>
    (await admin.from('subscriptions').select('*').eq('id', a.subscriptionId).single()).data
  const readStatesOfA = async () =>
    (await admin.from('read_states').select('entry_id').eq('user_id', a.id)).data
  const notesOfA = async () =>
    (await admin.from('notes').select('entry_id, body').eq('user_id', a.id)).data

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
    // Deleting the users cascades to their sources, entries, read states and notes.
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id)
  }, 60_000)

  beforeEach(() => {
    fetchFeedXml.mockReset()
  })

  it('first refresh loads the feed and records the fetch time', async () => {
    fetchFeedXml.mockResolvedValue(rss([ONE, TWO]))
    const res = await post(a.subscriptionId, a.client)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ newEntries: 2, failed: 0 })
    expect(fetchFeedXml).toHaveBeenCalledWith(a.feedUrl)
    expect((await entriesOfA()).map((e) => e.entry_key)).toEqual(['post-1', 'post-2'])
    expect((await subOfA())?.last_fetched_at).not.toBeNull()
  })

  it('refreshing an unchanged feed keeps entry ids, read state and notes', async () => {
    const before = await entriesOfA()
    const first = before.find((e) => e.entry_key === 'post-1')!
    // The reader marks post 1 read and writes a note on it, through their own session.
    expect((await a.client.from('read_states').insert({ user_id: a.id, entry_id: first.id })).error).toBeNull()
    expect(
      (await a.client.from('notes').insert({ user_id: a.id, entry_id: first.id, body: 'Keep me' })).error
    ).toBeNull()

    fetchFeedXml.mockResolvedValue(rss([ONE, TWO]))
    const res = await post(a.subscriptionId, a.client)
    expect(await res.json()).toMatchObject({ newEntries: 0, failed: 0 })

    expect(await entriesOfA()).toEqual(before)
    expect(await readStatesOfA()).toEqual([{ entry_id: first.id }])
    expect(await notesOfA()).toEqual([{ entry_id: first.id, body: 'Keep me' }])
  })

  it('adds only new entries and keeps entries that have left the feed', async () => {
    const before = await entriesOfA()
    fetchFeedXml.mockResolvedValue(rss([TWO, THREE])) // post 1 dropped out of the feed
    const res = await post(a.subscriptionId, a.client)
    expect(await res.json()).toMatchObject({ newEntries: 1, failed: 0 })

    const after = await entriesOfA()
    expect(after.map((e) => e.entry_key)).toEqual(['post-1', 'post-2', 'post-3'])
    for (const e of before) expect(after).toContainEqual(e)
    expect(await readStatesOfA()).toHaveLength(1)
    expect(await notesOfA()).toHaveLength(1)
  })

  it('a failed fetch records the reason and time and keeps every entry, read state and note', async () => {
    const before = await entriesOfA()
    fetchFeedXml.mockRejectedValue(new Error('Feed server returned 500 Internal Server Error'))
    const res = await post(a.subscriptionId, a.client)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      failed: 1,
      error: 'Feed server returned 500 Internal Server Error',
    })

    const sub = await subOfA()
    expect(sub?.last_error).toBe('Feed server returned 500 Internal Server Error')
    expect(sub?.last_error_at).not.toBeNull()
    expect(await entriesOfA()).toEqual(before)
    expect(await readStatesOfA()).toHaveLength(1)
    expect(await notesOfA()).toEqual([{ entry_id: before[0].id, body: 'Keep me' }])
  })

  it('a feed that no longer parses is a failure too, and also keeps entries', async () => {
    const before = await entriesOfA()
    fetchFeedXml.mockResolvedValue('<html><body>Moved</body></html>')
    expect(await (await post(a.subscriptionId, a.client)).json()).toMatchObject({ failed: 1 })
    expect((await subOfA())?.last_error).toMatch(/RSS or Atom/)
    expect(await entriesOfA()).toEqual(before)
  })

  it('the next successful refresh clears the error', async () => {
    fetchFeedXml.mockResolvedValue(rss([TWO, THREE]))
    await post(a.subscriptionId, a.client)
    const sub = await subOfA()
    expect(sub?.last_error).toBeNull()
    expect(sub?.last_error_at).toBeNull()
  })

  it("another user's subscription id gives 404, fetches nothing and changes nothing", async () => {
    const before = await subOfA()
    fetchFeedXml.mockRejectedValue(new Error('should not be fetched'))
    const res = await post(a.subscriptionId, b.client)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
    expect(fetchFeedXml).not.toHaveBeenCalled()
    expect(await subOfA()).toEqual(before)
  })

  it('a malformed or unknown id gives 404, and no session gives 401', async () => {
    expect((await post('not-a-uuid', a.client)).status).toBe(404)
    expect((await post(randomUUID(), a.client)).status).toBe(404)
    const anon = createClient(url!, publishableKey!, noSession)
    expect((await post(a.subscriptionId, anon)).status).toBe(401)
    session.client = anon
    expect((await refreshAll()).status).toBe(401)
    expect(fetchFeedXml).not.toHaveBeenCalled()
  })

  it("refresh-all fetches only the caller's sources and skips ones refreshed in the last 2 minutes", async () => {
    // A was refreshed moments ago; B has never been fetched.
    await admin.from('subscriptions').update({ last_fetched_at: null }).eq('id', b.subscriptionId)
    fetchFeedXml.mockResolvedValue(rss([ONE]))

    session.client = b.client
    expect(await (await refreshAll()).json()).toEqual({
      newEntries: 1,
      refreshed: 1,
      failed: 0,
      skipped: 0,
      deferred: 0,
    })
    expect(fetchFeedXml.mock.calls).toEqual([[b.feedUrl]])

    fetchFeedXml.mockClear()
    session.client = a.client
    expect(await (await refreshAll()).json()).toMatchObject({ refreshed: 0, skipped: 1 })
    expect(fetchFeedXml).not.toHaveBeenCalled()
  })
})
