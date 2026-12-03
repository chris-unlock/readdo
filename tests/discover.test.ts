import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// No real DNS: every name is public except `internal.example`.
vi.mock('node:dns/promises', () => ({
  default: {
    lookup: vi.fn(async (host: string) =>
      host === 'internal.example'
        ? [{ address: '10.0.0.7', family: 4 }]
        : [{ address: '93.184.216.34', family: 4 }]
    ),
  },
}))

import { resolveFeed, rankFeedLinks, NO_FEED_FOUND } from '@/lib/feed/discover'
import { FetchBlockedError } from '@/lib/feed/fetch'

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Example</title>
<link>https://example.com/</link><item><title>One</title><link>https://example.com/1</link>
<guid>1</guid><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`

const html = (head: string) =>
  `<!DOCTYPE html><html><head><title>Site</title>${head}</head><body><p>Hi</p></body></html>`

type Route = () => Response
let routes: Record<string, Route>
let fetchSpy: ReturnType<typeof vi.fn>

const htmlResponse = (body: string) =>
  new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
const feedResponse = () =>
  new Response(RSS, { status: 200, headers: { 'content-type': 'application/rss+xml' } })
const redirect = (location: string) => new Response(null, { status: 301, headers: { location } })

const requested = () => fetchSpy.mock.calls.map(([input]) => String(input))

beforeEach(() => {
  routes = {}
  fetchSpy = vi.fn(async (input: URL | string) => {
    const route = routes[String(input)]
    return route ? route() : new Response('not found', { status: 404, statusText: 'Not Found' })
  })
  vi.stubGlobal('fetch', fetchSpy)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resolveFeed: unsafe discovered links are refused', () => {
  it('refuses an advertised feed on an IP-literal private address without fetching it', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="http://169.254.169.254/latest/feed">'))

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toBeInstanceOf(
      FetchBlockedError
    )
    expect(requested().some((u) => u.includes('169.254.169.254'))).toBe(false)
  })

  it('refuses an advertised feed whose host name resolves to a private address', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/atom+xml" href="http://internal.example/feed">'))

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toBeInstanceOf(
      FetchBlockedError
    )
    expect(requested().some((u) => u.includes('internal.example'))).toBe(false)
  })

  it('refuses an advertised feed with a non-HTTP(S) scheme', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="file:///etc/passwd">'))

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toBeInstanceOf(
      FetchBlockedError
    )
    expect(requested().some((u) => u.startsWith('file:'))).toBe(false)
  })

  it('refuses a discovered feed that redirects to a private address', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="/feed.xml">'))
    routes['https://example.com/feed.xml'] = () => redirect('http://127.0.0.1/feed')

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toBeInstanceOf(
      FetchBlockedError
    )
    expect(requested().some((u) => u.includes('127.0.0.1'))).toBe(false)
  })
})

describe('rankFeedLinks: whole-site feed first', () => {
  it('prefers /feed/ over a category feed listed first (Jalopnik layout)', () => {
    expect(
      rankFeedLinks(['https://www.jalopnik.com/category/news/feed/', 'https://www.jalopnik.com/feed/'])
    ).toEqual(['https://www.jalopnik.com/feed/', 'https://www.jalopnik.com/category/news/feed/'])
  })

  it('puts comments feeds last even when their path is short', () => {
    expect(
      rankFeedLinks(['https://ex.com/comments/', 'https://ex.com/blog/feed/'])
    ).toEqual(['https://ex.com/blog/feed/', 'https://ex.com/comments/'])
  })

  it('keeps page order for equal paths', () => {
    expect(rankFeedLinks(['https://a.com/rss', 'https://b.com/rss'])).toEqual([
      'https://a.com/rss',
      'https://b.com/rss',
    ])
  })

  it('subscribes to the whole-site feed end to end', async () => {
    routes['https://www.jalopnik.com/'] = () =>
      htmlResponse(
        html(
          '<link rel="alternate" type="application/rss+xml" title="News" href="https://www.jalopnik.com/category/news/feed/">' +
            '<link rel="alternate" type="application/rss+xml" title="RSS 2.0" href="https://www.jalopnik.com/feed/">' +
            '<link rel="alternate" type="application/rss+xml" title="Comments" href="https://www.jalopnik.com/comments/feed/">'
        )
      )
    routes['https://www.jalopnik.com/feed/'] = feedResponse
    routes['https://www.jalopnik.com/category/news/feed/'] = feedResponse

    const out = await resolveFeed('https://www.jalopnik.com', { discover: true })
    expect(out.feedUrl).toBe('https://www.jalopnik.com/feed/')
    expect(requested()).not.toContain('https://www.jalopnik.com/category/news/feed/')
  })
})

describe('resolveFeed: discovery', () => {
  it('resolves a relative feed link against the final URL after a redirect', async () => {
    routes['https://example.com/blog'] = () => redirect('https://www.example.com/blog/')
    routes['https://www.example.com/blog/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="feed.xml">'))
    routes['https://www.example.com/blog/feed.xml'] = feedResponse

    const resolved = await resolveFeed('https://example.com/blog', { discover: true })
    expect(resolved.feedUrl).toBe('https://www.example.com/blog/feed.xml')
    expect(resolved.xml).toBe(RSS)
  })

  it('treats a bare domain as https', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="/rss.xml">'))
    routes['https://example.com/rss.xml'] = feedResponse

    const resolved = await resolveFeed('example.com', { discover: true })
    expect(requested()[0]).toBe('https://example.com/')
    expect(resolved.feedUrl).toBe('https://example.com/rss.xml')
  })

  it('stores the discovered feed URL, not the page URL or a redirect target', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(
        html('<link rel="alternate" type="application/rss+xml" href="https://feeds.example.org/main">')
      )
    routes['https://feeds.example.org/main'] = () => redirect('https://cdn.example.org/main.xml')
    routes['https://cdn.example.org/main.xml'] = feedResponse

    const resolved = await resolveFeed('https://example.com/', { discover: true })
    expect(resolved.feedUrl).toBe('https://feeds.example.org/main')
  })

  it('uses a feed URL directly when the input is already a feed', async () => {
    routes['https://example.com/feed.xml'] = feedResponse

    const resolved = await resolveFeed('https://example.com/feed.xml', { discover: true })
    expect(resolved.feedUrl).toBe('https://example.com/feed.xml')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('ignores non-feed alternates and tries at most three advertised links', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(
        html(
          [
            '<link rel="alternate" hreflang="fr" href="/fr/">',
            '<link rel="alternate" type="application/feed+json" href="/feed.json">',
            '<link rel="alternate" type="application/rss+xml" href="/a">',
            '<link rel="alternate" type="application/rss+xml" href="/b">',
            '<link rel="alternate" type="application/rss+xml" href="/c">',
            '<link rel="alternate" type="application/rss+xml" href="/d">',
          ].join('')
        )
      )
    routes['https://example.com/d'] = feedResponse

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toThrow(NO_FEED_FOUND)
    const urls = requested()
    expect(urls).toContain('https://example.com/c')
    expect(urls).not.toContain('https://example.com/d')
    expect(urls).not.toContain('https://example.com/fr/')
    expect(urls).not.toContain('https://example.com/feed.json')
  })

  it('falls back to common feed paths on the same origin', async () => {
    routes['https://example.com/about'] = () => htmlResponse(html(''))
    routes['https://example.com/atom.xml'] = feedResponse

    const resolved = await resolveFeed('https://example.com/about', { discover: true })
    expect(resolved.feedUrl).toBe('https://example.com/atom.xml')
    expect(requested().every((u) => u.startsWith('https://example.com/'))).toBe(true)
  })

  it('tells the reader when a page has no feed', async () => {
    routes['https://example.com/'] = () => htmlResponse(html(''))

    await expect(resolveFeed('https://example.com/', { discover: true })).rejects.toThrow(
      new Error("We couldn't find a feed on that page. Try the feed's own URL.")
    )
  })

  it('bounds total discovery time', async () => {
    fetchSpy.mockImplementation(
      (_input: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          )
        })
    )

    const started = Date.now()
    await expect(
      resolveFeed('https://example.com/', { discover: true, budgetMs: 50 })
    ).rejects.toThrow(/took too long/)
    expect(Date.now() - started).toBeLessThan(2000)
  })
})

describe('resolveFeed: discover false (OPML import)', () => {
  it('treats the input as a feed URL and does not look for links', async () => {
    routes['https://example.com/'] = () =>
      htmlResponse(html('<link rel="alternate" type="application/rss+xml" href="/feed.xml">'))
    routes['https://example.com/feed.xml'] = feedResponse

    const resolved = await resolveFeed('https://example.com/', { discover: false })
    expect(resolved.feedUrl).toBe('https://example.com/')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('does not add a scheme to a bare domain', async () => {
    await expect(resolveFeed('example.com', { discover: false })).rejects.toBeInstanceOf(
      FetchBlockedError
    )
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
