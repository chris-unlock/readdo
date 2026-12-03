import { describe, expect, it, vi } from 'vitest'
import { XMLParser } from 'fast-xml-parser'
import {
  OpmlError,
  buildOpml,
  importOpmlFeeds,
  parseOpml,
  summarizeImport,
  type SubscribeFn,
} from '@/lib/opml'

const opml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0"><head><title>t</title></head><body>${body}</body></opml>`

describe('parseOpml: unsafe input', () => {
  it('rejects a DOCTYPE', () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE opml><opml version="2.0"><body/></opml>`
    expect(() => parseOpml(xml)).toThrow(OpmlError)
  })

  it('rejects an entity declaration (billion laughs / external entity)', () => {
    const xml = `<?xml version="1.0"?>
<!DOCTYPE opml [<!ENTITY lol "lol"><!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<opml version="2.0"><body><outline text="&lol;" xmlUrl="https://example.com/&xxe;"/></body></opml>`
    expect(() => parseOpml(xml)).toThrow(/DOCTYPE or entities/)
  })

  it('rejects a lowercase or bare <!ENTITY without a DOCTYPE', () => {
    expect(() => parseOpml(`<!entity x "y">${opml('')}`)).toThrow(OpmlError)
  })

  it('does not expand undeclared entity references', () => {
    const { feeds } = parseOpml(opml('<outline text="a &custom; b" xmlUrl="https://example.com/feed"/>'))
    expect(feeds[0].title).toBe('a &custom; b')
  })

  it('rejects non-OPML and malformed XML', () => {
    expect(() => parseOpml('<rss><channel/></rss>')).toThrow(OpmlError)
    expect(() => parseOpml('<opml><body>')).toThrow(OpmlError)
  })
})

describe('parseOpml: outlines', () => {
  it('skips and reports javascript:, file:, data: and other non-HTTP xmlUrl values', () => {
    const { feeds, skipped } = parseOpml(
      opml(`
        <outline text="JS" xmlUrl="javascript:alert(1)"/>
        <outline text="File" xmlUrl="file:///etc/passwd"/>
        <outline text="Data" xmlUrl="data:text/xml,&lt;rss/&gt;"/>
        <outline text="FTP" xmlUrl="ftp://example.com/feed"/>
        <outline text="Relative" xmlUrl="/feed.xml"/>
        <outline text="Good" xmlUrl="https://example.com/feed"/>`)
    )
    expect(feeds).toEqual([{ title: 'Good', url: 'https://example.com/feed' }])
    expect(skipped.map((s) => s.title)).toEqual(['JS', 'File', 'Data', 'FTP', 'Relative'])
    expect(skipped.every((s) => s.reason === 'Not an http or https feed URL.')).toBe(true)
  })

  it('flattens nested folders', () => {
    const { feeds, skipped } = parseOpml(
      opml(`
        <outline text="Tech">
          <outline text="A" xmlUrl="https://a.example/feed"/>
          <outline text="Deeper">
            <outline text="B" type="rss" xmlUrl="https://b.example/rss"/>
          </outline>
        </outline>
        <outline text="C" xmlUrl="http://c.example/atom"/>`)
    )
    expect(feeds.map((f) => f.title)).toEqual(['A', 'B', 'C'])
    expect(skipped).toEqual([])
  })

  it('reads xmlUrl case-insensitively and decodes predefined entities', () => {
    const { feeds } = parseOpml(opml('<outline TITLE="Q &amp; A" XMLURL="https://example.com/f?a=1&amp;b=2"/>'))
    expect(feeds).toEqual([{ title: 'Q & A', url: 'https://example.com/f?a=1&b=2' }])
  })

  it('collapses duplicates within the file', () => {
    const { feeds } = parseOpml(
      opml(`
        <outline text="One" xmlUrl="https://example.com/feed"/>
        <outline text="Folder"><outline text="Again" xmlUrl="https://EXAMPLE.com/feed#x"/></outline>
        <outline text="Two" xmlUrl="https://example.com/other"/>`)
    )
    expect(feeds).toEqual([
      { title: 'One', url: 'https://example.com/feed' },
      { title: 'Two', url: 'https://example.com/other' },
    ])
  })

  it('reports leaf outlines with no feed URL', () => {
    const { skipped } = parseOpml(opml('<outline text="Just a note"/>'))
    expect(skipped).toEqual([{ title: 'Just a note', url: '', reason: 'No feed URL.' }])
  })
})

const feedsOf = (n: number, host = 'example.com') => ({
  feeds: Array.from({ length: n }, (_, i) => ({ title: `F${i}`, url: `https://${host}/feed/${i}` })),
  skipped: [],
})

describe('importOpmlFeeds', () => {
  it('reports feeds already in the library and never calls subscribe for them', async () => {
    const parsed = feedsOf(3)
    const subscribe = vi.fn<SubscribeFn>()
    const results = await importOpmlFeeds(parsed, parsed.feeds.map((f) => f.url), subscribe)
    expect(subscribe).not.toHaveBeenCalled()
    expect(results.map((r) => r.status)).toEqual(['already_subscribed', 'already_subscribed', 'already_subscribed'])
  })

  it('attempts at most the limit and reports the rest not attempted', async () => {
    const subscribe = vi.fn<SubscribeFn>(async () => ({ ok: true, entryCount: 1 }))
    const results = await importOpmlFeeds(feedsOf(53), [], subscribe)
    expect(subscribe).toHaveBeenCalledTimes(50)
    expect(summarizeImport(results)).toMatchObject({ added: 50, not_attempted: 3 })
    expect(results[52].message).toMatch(/limit of 50/)
  })

  it('runs no more than 4 at a time', async () => {
    let active = 0
    let peak = 0
    const subscribe: SubscribeFn = async () => {
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 2))
      active--
      return { ok: true, entryCount: 0 }
    }
    await importOpmlFeeds(feedsOf(12), [], subscribe)
    expect(peak).toBe(4)
  })

  it('stops starting new feeds after the deadline', async () => {
    let t = 0
    const subscribe = vi.fn<SubscribeFn>(async () => {
      t += 25_000
      return { ok: true, entryCount: 0 }
    })
    const results = await importOpmlFeeds(feedsOf(5), [], subscribe, { concurrency: 1, now: () => t })
    expect(subscribe).toHaveBeenCalledTimes(2)
    expect(results.slice(2).every((r) => r.status === 'not_attempted' && /Out of time/.test(r.message ?? ''))).toBe(true)
  })

  it('reports each failure reason, treats 409 as already subscribed, and lists skipped outlines', async () => {
    const subscribe: SubscribeFn = async (url) => {
      if (url.includes('/0')) return { ok: false, status: 400, error: 'That address is not allowed.' }
      if (url.includes('/1')) return { ok: false, status: 409, error: 'dup' }
      throw new Error('boom')
    }
    const results = await importOpmlFeeds(
      { ...feedsOf(3), skipped: [{ title: 'JS', url: 'javascript:x', reason: 'Not an http or https feed URL.' }] },
      [],
      subscribe
    )
    expect(results.map((r) => [r.status, r.message])).toEqual([
      ['failed', 'That address is not allowed.'],
      ['already_subscribed', undefined],
      ['failed', 'boom'],
      ['skipped', 'Not an http or https feed URL.'],
    ])
  })
})

describe('buildOpml', () => {
  const reparse = (xml: string) =>
    new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', isArray: (n) => n === 'outline' }).parse(xml)

  it('escapes & < > " and round-trips through the importer', () => {
    const xml = buildOpml([
      { feed_url: 'https://example.com/f?a=1&b="2"', title: 'Tom & Jerry <"live">', site_url: 'https://example.com/?x=<y>' },
    ])
    expect(xml).toContain('text="Tom &amp; Jerry &lt;&quot;live&quot;&gt;"')
    expect(xml).toContain('xmlUrl="https://example.com/f?a=1&amp;b=&quot;2&quot;"')
    expect(xml).toContain('htmlUrl="https://example.com/?x=&lt;y&gt;"')
    expect(xml).not.toMatch(/<!DOCTYPE/i)
    const outline = reparse(xml).opml.body.outline[0]
    expect(outline['@_title']).toBe('Tom & Jerry <"live">')
    expect(parseOpml(xml).feeds).toEqual([
      { title: 'Tom & Jerry <"live">', url: new URL('https://example.com/f?a=1&b="2"').href },
    ])
  })

  it('produces a valid OPML 2.0 document with zero subscriptions', () => {
    const xml = buildOpml([])
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/)
    expect(xml).toContain('<opml version="2.0">')
    expect(reparse(xml).opml.body).toBe('')
    expect(parseOpml(xml)).toEqual({ feeds: [], skipped: [] })
  })
})
