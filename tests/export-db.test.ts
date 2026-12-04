import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { ReaddoExport } from '@/lib/export'

// REQ-EXP-1/2 against the LOCAL Docker stack only, through the real route
// handler with each user's own session. Same switches and host guard as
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

const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))

import { GET } from '@/app/api/export/route'

/** Bodies that must survive the export byte for byte. */
const A_BODIES = [
  '# Heading\n\n- item **bold** _em_ `code`\n\n```js\nconst x = "</script>"\n```\n',
  '  leading and trailing spaces, CRLF\r\nline two 🙂👩🏽‍💻 \u00e9\u0301 \t\n\n',
  '</script><script>alert(1)</script> <!-- comment --> &amp; \\ backslash ${x}',
]
const B_BODY = 'B’s only note: [link](https://example.invalid) ✅'
/** More than one PostgREST page (max_rows = 1000). */
const B_READ_COUNT = 1001

type TestUser = { id: string; email: string; client: SupabaseClient; subscriptionId: string; entryIds: string[] }

describe.skipIf(!enabled)('data export ownership (local stack)', () => {
  let admin: SupabaseClient
  let a: TestUser
  let b: TestUser
  const createdUserIds: string[] = []

  async function createUser(label: string, entryCount: number): Promise<TestUser> {
    const email = `readdo-test-${label}-${randomUUID()}@example.invalid`
    const password = randomUUID()
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`)
    createdUserIds.push(data.user.id)
    const client = createClient(url!, publishableKey!, noSession)
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw new Error(`could not sign in test user: ${signIn.error.message}`)

    const sub = await admin
      .from('subscriptions')
      .insert({
        user_id: data.user.id,
        feed_url: `https://example.invalid/${label}/feed`,
        site_url: `https://example.invalid/${label}`,
        title: `Source ${label}`,
      })
      .select('id')
      .single()
    if (sub.error) throw new Error(sub.error.message)

    const entryIds: string[] = []
    for (let start = 0; start < entryCount; start += 500) {
      const rows = Array.from({ length: Math.min(500, entryCount - start) }, (_, i) => {
        const n = start + i
        return {
          subscription_id: sub.data.id,
          user_id: data.user.id,
          entry_key: `${label}-${n}`,
          title: `${label} entry ${n}`,
          link: `https://example.invalid/${label}/${n}`,
          author: `${label} author`,
          published_at: new Date(Date.UTC(2026, 0, 1) + n * 60_000).toISOString(),
        }
      })
      const res = await admin.from('feed_entries').insert(rows).select('id, entry_key')
      if (res.error) throw new Error(res.error.message)
      const byKey = new Map(res.data.map((r) => [r.entry_key, r.id]))
      for (const r of rows) entryIds.push(byKey.get(r.entry_key)!)
    }
    return { id: data.user.id, email, client, subscriptionId: sub.data.id, entryIds }
  }

  async function insert(table: string, rows: object[]) {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await admin.from(table).insert(rows.slice(i, i + 500))
      if (error) throw new Error(error.message)
    }
  }

  beforeAll(async () => {
    const host = new URL(url!).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`Refusing to run: ${host} is not the local Supabase stack.`)
    }
    admin = createClient(url!, serviceKey!, noSession)
    a = await createUser('a', 3)
    b = await createUser('b', B_READ_COUNT)

    await insert('notes', A_BODIES.map((body, i) => ({ user_id: a.id, entry_id: a.entryIds[i], body })))
    await insert('read_states', a.entryIds.map((entry_id) => ({ user_id: a.id, entry_id })))
    await insert('notes', [{ user_id: b.id, entry_id: b.entryIds[0], body: B_BODY }])
    await insert('read_states', b.entryIds.map((entry_id) => ({ user_id: b.id, entry_id })))
  }, 120_000)

  afterAll(async () => {
    // Deleting the users cascades to their sources, entries, notes and read states.
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id)
  }, 60_000)

  async function exportAs(user: TestUser, format?: 'json' | 'markdown') {
    session.client = user.client
    const query = format ? `?format=${format}` : ''
    return GET(new Request(`http://localhost/api/export${query}`))
  }

  it('JSON is the default, downloads as an attachment and is never cached', async () => {
    const res = await exportAs(a)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="readdo-export-\d{4}-\d{2}-\d{2}\.json"$/
    )
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })

  it('A’s export has A’s data, with note bodies exactly as stored', async () => {
    const data = (await (await exportAs(a, 'json')).json()) as ReaddoExport
    expect(data.version).toBe(1)
    expect(data.account).toEqual({ email: a.email })
    expect(data.subscriptions).toEqual([
      {
        title: 'Source a',
        feed_url: 'https://example.invalid/a/feed',
        site_url: 'https://example.invalid/a',
        created_at: expect.any(String),
      },
    ])
    expect(data.notes.map((n) => n.body).sort()).toEqual([...A_BODIES].sort())
    const first = data.notes.find((n) => n.body === A_BODIES[0])!
    expect(first.entry).toEqual({
      title: 'a entry 0',
      link: 'https://example.invalid/a/0',
      author: 'a author',
      published_at: expect.any(String),
      source_title: 'Source a',
    })
    expect(data.read_entries).toHaveLength(3)
    expect(data.read_entries.every((r) => r.source_title === 'Source a')).toBe(true)
  })

  it('B’s export contains none of A’s subscriptions, notes or read entries', async () => {
    const res = await exportAs(b, 'json')
    const text = await res.text()
    const data = JSON.parse(text) as ReaddoExport
    expect(data.account).toEqual({ email: b.email })
    expect(data.subscriptions.map((s) => s.feed_url)).toEqual(['https://example.invalid/b/feed'])
    expect(data.notes.map((n) => n.body)).toEqual([B_BODY])
    expect(data.read_entries.every((r) => r.link.startsWith('https://example.invalid/b/'))).toBe(true)
    expect(text).not.toContain('example.invalid/a')
    expect(text).not.toContain(a.email)
    for (const body of A_BODIES) expect(text).not.toContain(JSON.stringify(body).slice(1, -1))
  })

  it('pages past the 1,000-row cap: all of B’s read entries are exported once', async () => {
    const data = (await (await exportAs(b, 'json')).json()) as ReaddoExport
    expect(data.read_entries).toHaveLength(B_READ_COUNT)
    expect(new Set(data.read_entries.map((r) => r.link)).size).toBe(B_READ_COUNT)
  })

  it('the Markdown file has the caller’s notes verbatim and nothing of the other user', async () => {
    const resA = await exportAs(a, 'markdown')
    expect(resA.status).toBe(200)
    expect(resA.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
    expect(resA.headers.get('content-disposition')).toMatch(
      /^attachment; filename="readdo-notes-\d{4}-\d{2}-\d{2}\.md"$/
    )
    expect(resA.headers.get('cache-control')).toBe('private, no-store')
    const mdA = await resA.text()
    for (const body of A_BODIES) expect(mdA).toContain(body)
    expect(mdA).not.toContain(B_BODY)

    const mdB = await (await exportAs(b, 'markdown')).text()
    expect(mdB).toContain(B_BODY)
    for (const body of A_BODIES) expect(mdB).not.toContain(body)
    expect(mdB).not.toContain('a entry')
  })
})
