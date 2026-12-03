import { afterEach, describe, expect, it, vi } from 'vitest'

// Real route, real subscribeToFeed and real fetch policy. Only the session and
// the database are faked; global fetch is a spy so nothing leaves the machine.
const inserts: unknown[] = []
const fakeClient = {
  auth: { getUser: async () => ({ data: { user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' } } }) },
  from: () => {
    const b = {
      select: () => b,
      order: async () => ({ data: [], error: null }),
      insert: (row: unknown) => {
        inserts.push(row)
        return b
      },
    }
    return b
  },
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient }))

import { POST } from '@/app/api/opml/route'

afterEach(() => vi.unstubAllGlobals())

describe('OPML import under the safe fetch policy', () => {
  it('refuses private and loopback hosts per feed, makes no request and writes nothing', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const xml = `<?xml version="1.0"?><opml version="2.0"><body>
      <outline text="Loopback" xmlUrl="http://127.0.0.1/feed"/>
      <outline text="Metadata" xmlUrl="http://169.254.169.254/latest/meta-data"/>
      <outline text="Localhost" xmlUrl="http://localhost/feed"/>
    </body></opml>`
    const res = await POST(
      new Request('http://localhost/api/opml', { method: 'POST', headers: { 'content-type': 'text/xml' }, body: xml })
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.results).toHaveLength(3)
    for (const r of data.results) {
      expect(r.status).toBe('failed')
      expect(typeof r.message).toBe('string')
      expect(r.message.length).toBeGreaterThan(0)
    }
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(inserts).toEqual([])
  })
})
