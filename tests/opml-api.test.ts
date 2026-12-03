import { beforeEach, describe, expect, it, vi } from 'vitest'

// No network and no database: the session, the library and subscribeToFeed are all fakes.
const getUser = vi.fn()
const getSubscriptions = vi.fn()
const subscribeToFeed = vi.fn()

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser } }) }))
vi.mock('@/lib/db', () => ({ getSubscriptions: (...a: unknown[]) => getSubscriptions(...a) }))
vi.mock('@/lib/feed/subscribe', () => ({ subscribeToFeed: (...a: unknown[]) => subscribeToFeed(...a) }))

import { GET, POST, maxDuration } from '@/app/api/opml/route'

const USER = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }

const opml = (body: string) =>
  `<?xml version="1.0"?><opml version="2.0"><head/><body>${body}</body></opml>`

function multipart(text: string, field = 'file') {
  const form = new FormData()
  form.append(field, new File([text], 'subs.opml', { type: 'text/x-opml' }))
  return new Request('http://localhost/api/opml', { method: 'POST', body: form })
}

const raw = (text: string) =>
  new Request('http://localhost/api/opml', { method: 'POST', headers: { 'content-type': 'text/xml' }, body: text })

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: USER } })
  getSubscriptions.mockReset().mockResolvedValue([])
  subscribeToFeed.mockReset().mockImplementation(async (_s, _u, url: string) => ({
    ok: true,
    subscription: { id: 'sub', title: `Title of ${url}` },
    entryCount: 3,
  }))
})

describe('signed out', () => {
  beforeEach(() => getUser.mockResolvedValue({ data: { user: null } }))

  it('GET /api/opml -> 401', async () => {
    expect((await GET()).status).toBe(401)
    expect(getSubscriptions).not.toHaveBeenCalled()
  })

  it('POST /api/opml -> 401 and fetches nothing', async () => {
    const res = await POST(multipart(opml('<outline xmlUrl="https://example.com/feed"/>')))
    expect(res.status).toBe(401)
    expect(subscribeToFeed).not.toHaveBeenCalled()
  })
})

describe('GET /api/opml (export)', () => {
  it('downloads an attachment with escaped attributes', async () => {
    getSubscriptions.mockResolvedValue([
      { feed_url: 'https://example.com/rss?a=1&b=2', title: 'A & <B> "C"', site_url: 'https://example.com' },
    ])
    const res = await GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="readdo-subscriptions.opml"')
    expect(res.headers.get('content-type')).toMatch(/opml/)
    const body = await res.text()
    expect(body).toContain('title="A &amp; &lt;B&gt; &quot;C&quot;"')
    expect(body).toContain('xmlUrl="https://example.com/rss?a=1&amp;b=2"')
  })

  it('works with zero subscriptions', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<opml version="2.0">')
  })
})

describe('POST /api/opml (import)', () => {
  it('sets maxDuration to 60 seconds', () => {
    expect(maxDuration).toBe(60)
  })

  it('subscribes without discovery and returns one result per feed', async () => {
    const res = await POST(
      multipart(
        opml(`<outline text="Folder">
          <outline text="One" xmlUrl="https://one.example/feed"/>
          <outline text="Dup" xmlUrl="https://one.example/feed"/>
        </outline>
        <outline text="JS" xmlUrl="javascript:alert(1)"/>`)
      )
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(subscribeToFeed).toHaveBeenCalledTimes(1)
    expect(subscribeToFeed.mock.calls[0][1]).toBe(USER.id)
    expect(subscribeToFeed.mock.calls[0][2]).toBe('https://one.example/feed')
    expect(subscribeToFeed.mock.calls[0][3]).toEqual({ discover: false })
    expect(data.results).toEqual([
      { title: 'Title of https://one.example/feed', url: 'https://one.example/feed', status: 'added', entryCount: 3 },
      { title: 'JS', url: 'javascript:alert(1)', status: 'skipped', message: 'Not an http or https feed URL.' },
    ])
    expect(data.summary).toEqual({ added: 1, already_subscribed: 0, failed: 0, skipped: 1, not_attempted: 0 })
  })

  it('accepts a raw XML body', async () => {
    const res = await POST(raw(opml('<outline xmlUrl="https://one.example/feed"/>')))
    expect(res.status).toBe(200)
    expect(subscribeToFeed).toHaveBeenCalledTimes(1)
  })

  it('repeat import of feeds already in the library reports already subscribed and fetches nothing', async () => {
    getSubscriptions.mockResolvedValue([
      { feed_url: 'https://one.example/feed', title: 'One', site_url: null },
      { feed_url: 'https://two.example/feed', title: 'Two', site_url: null },
    ])
    const exported = await (await GET()).text()
    const res = await POST(multipart(exported))
    const data = await res.json()
    expect(subscribeToFeed).not.toHaveBeenCalled()
    expect(data.results.map((r: { status: string }) => r.status)).toEqual(['already_subscribed', 'already_subscribed'])
  })

  it('reports a refused private-host feed with the fetch policy reason', async () => {
    subscribeToFeed.mockResolvedValue({ ok: false, status: 400, error: 'That address is not allowed.' })
    const data = await (await POST(multipart(opml('<outline text="Local" xmlUrl="http://127.0.0.1/feed"/>')))).json()
    expect(data.results).toEqual([
      { title: 'Local', url: 'http://127.0.0.1/feed', status: 'failed', message: 'That address is not allowed.' },
    ])
  })

  it('subscribes to 50 feeds and reports the rest not attempted', async () => {
    const outlines = Array.from({ length: 55 }, (_, i) => `<outline xmlUrl="https://e.example/${i}"/>`).join('')
    const data = await (await POST(multipart(opml(outlines)))).json()
    expect(subscribeToFeed).toHaveBeenCalledTimes(50)
    expect(data.summary).toMatchObject({ added: 50, not_attempted: 5 })
  })

  it('rejects a DOCTYPE with 400 and fetches nothing', async () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "http://169.254.169.254/">]><opml><body><outline xmlUrl="https://a.example/&e;"/></body></opml>`
    const res = await POST(multipart(xml))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/DOCTYPE/)
    expect(subscribeToFeed).not.toHaveBeenCalled()
  })

  it('rejects files over 1 MB (multipart and raw) with 413', async () => {
    const big = opml(`<outline text="${'x'.repeat(1024 * 1024)}" xmlUrl="https://a.example/feed"/>`)
    expect((await POST(multipart(big))).status).toBe(413)
    expect((await POST(raw(big))).status).toBe(413)
    expect(subscribeToFeed).not.toHaveBeenCalled()
  })

  it('rejects a missing file field and an empty body with 400', async () => {
    expect((await POST(multipart(opml(''), 'other'))).status).toBe(400)
    expect((await POST(raw(''))).status).toBe(400)
  })
})
