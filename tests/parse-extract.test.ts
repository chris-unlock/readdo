import { describe, expect, it } from 'vitest'
import { parseFeed } from '@/lib/feed/parse'
import { extractReadable } from '@/lib/feed/extract'

const rss = (items: string) =>
  `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
    <channel><title>Test Feed</title><link>https://example.com</link>${items}</channel></rss>`

describe('parseFeed', () => {
  it('parses RSS 2.0 entries and feed metadata', () => {
    const { meta, entries } = parseFeed(
      rss(`<item><title>Hello</title><link>https://example.com/a</link>
        <guid>abc-1</guid><pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate>
        <description>Body</description></item>`)
    )
    expect(meta).toEqual({ title: 'Test Feed', siteUrl: 'https://example.com' })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      entryKey: 'abc-1',
      title: 'Hello',
      link: 'https://example.com/a',
    })
    expect(entries[0].publishedAt.toISOString()).toBe('2026-11-02T10:00:00.000Z')
  })

  it('falls back to the link when an entry has no guid', () => {
    const { entries } = parseFeed(
      rss(`<item><title>No guid</title><link>https://example.com/no-guid</link></item>`)
    )
    expect(entries[0].entryKey).toBe('https://example.com/no-guid')
  })

  it('gives entries with no date a valid Date', () => {
    const { entries } = parseFeed(
      rss(`<item><title>No date</title><link>https://example.com/x</link></item>`)
    )
    expect(entries[0].publishedAt).toBeInstanceOf(Date)
    expect(Number.isNaN(entries[0].publishedAt.getTime())).toBe(false)
  })

  it('parses Atom 1.0 entries', () => {
    const { meta, entries } = parseFeed(`<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Feed</title>
        <link rel="alternate" href="https://atom.example.com"/>
        <entry><title>Entry</title><id>urn:uuid:1</id>
          <link rel="alternate" href="https://atom.example.com/1"/>
          <published>2026-11-03T08:00:00Z</published>
          <content type="html">&lt;p&gt;Hi&lt;/p&gt;</content></entry></feed>`)
    expect(meta.title).toBe('Atom Feed')
    expect(entries[0]).toMatchObject({
      entryKey: 'urn:uuid:1',
      link: 'https://atom.example.com/1',
    })
  })

  it('rejects documents that are not RSS or Atom', () => {
    expect(() => parseFeed('<html><body>not a feed</body></html>')).toThrow(
      /RSS or Atom/
    )
  })

  it('does not expand external entities', () => {
    const xml = `<?xml version="1.0"?>
      <!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
      <rss version="2.0"><channel><title>&xxe;</title></channel></rss>`
    // Safe outcomes: the parser refuses the document, or leaves the entity unexpanded.
    // Unsafe outcome: the referenced file's contents appear in the parsed output.
    let title = ''
    try {
      title = parseFeed(xml).meta.title
    } catch {
      return
    }
    expect(title).not.toMatch(/root:/)
  })
})

describe('extractReadable', () => {
  const longParagraph = '<p>' + 'Readable sentence. '.repeat(30) + '</p>'

  it('strips scripts, event handlers and javascript: links', () => {
    const html = `${longParagraph}<script>alert(1)</script>
      <img src="https://example.com/a.png" onerror="alert(2)">
      <a href="javascript:alert(3)">click</a>`
    const out = extractReadable(html, 'https://example.com/post') ?? ''
    expect(out).toContain('Readable sentence')
    expect(out).not.toMatch(/<script/i)
    expect(out).not.toMatch(/onerror/i)
    expect(out).not.toMatch(/javascript:/i)
  })

  it('removes data: URIs from images', () => {
    const html = `${longParagraph}<img src="data:image/png;base64,AAAA">`
    const out = extractReadable(html, 'https://example.com/post') ?? ''
    expect(out).not.toContain('data:')
  })

  it('returns null when there is no content', () => {
    expect(extractReadable(null, 'https://example.com')).toBeNull()
    expect(extractReadable('', 'https://example.com')).toBeNull()
  })
})
