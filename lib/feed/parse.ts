/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import { XMLParser } from 'fast-xml-parser'

export interface ParsedEntry {
  entryKey: string
  title: string
  link: string
  author: string | null
  publishedAt: Date
  rawHtml: string | null
  rawContent: Record<string, unknown>
}

export interface ParsedFeedMeta {
  title: string
  siteUrl: string | null
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  allowBooleanAttributes: true,
  processEntities: false,
  parseTagValue: true,
  parseAttributeValue: false,
  trimValues: true,
  cdataPropName: '__cdata',
})

function coerceText(val: unknown): string {
  if (!val) return ''
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'object') {
    const v = val as Record<string, unknown>
    if (v.__cdata) return String(v.__cdata).trim()
    if (v['#text']) return String(v['#text']).trim()
  }
  return String(val).trim()
}

function parseDate(val: unknown): Date | null {
  if (!val) return null
  const str = coerceText(val)
  if (!str) return null
  const d = new Date(str)
  return isNaN(d.getTime()) ? null : d
}

function extractLink(val: unknown): string {
  if (!val) return ''
  if (typeof val === 'string') return val.trim()
  if (Array.isArray(val)) {
    // Atom: <link> can be an array of objects
    const alternate = val.find(
      (l: any) => !l['@_rel'] || l['@_rel'] === 'alternate'
    )
    return alternate?.['@_href'] ?? val[0]?.['@_href'] ?? ''
  }
  if (typeof val === 'object') {
    const v = val as Record<string, unknown>
    return String(v['@_href'] ?? v['#text'] ?? '').trim()
  }
  return ''
}

function parseRssItems(channel: Record<string, unknown>): ParsedEntry[] {
  const rawItems = channel['item']
  if (!rawItems) return []
  const items = Array.isArray(rawItems) ? rawItems : [rawItems]

  return items.map((item: any) => {
    const link =
      coerceText(item['link']) ||
      coerceText(item['guid']) ||
      ''

    const guid = coerceText(item['guid']) || link

    const rawHtml =
      coerceText(item['content:encoded']) ||
      coerceText(item['content']) ||
      coerceText(item['description']) ||
      null

    return {
      entryKey: guid,
      title: coerceText(item['title']) || '(no title)',
      link,
      author:
        coerceText(item['dc:creator']) ||
        coerceText(item['author']) ||
        null,
      publishedAt:
        parseDate(item['pubDate']) ||
        parseDate(item['dc:date']) ||
        new Date(),
      rawHtml,
      rawContent: item,
    }
  })
}

function parseAtomEntries(feed: Record<string, unknown>): ParsedEntry[] {
  const rawEntries = feed['entry']
  if (!rawEntries) return []
  const entries = Array.isArray(rawEntries) ? rawEntries : [rawEntries]

  return entries.map((entry: any) => {
    const id = coerceText(entry['id'])
    const link = extractLink(entry['link']) || id

    const rawHtml =
      coerceText(entry['content']) ||
      coerceText(entry['summary']) ||
      null

    const authorNode = entry['author']
    const author = authorNode
      ? coerceText(authorNode['name']) || coerceText(authorNode)
      : null

    return {
      entryKey: id || link,
      title: coerceText(entry['title']) || '(no title)',
      link,
      author,
      publishedAt:
        parseDate(entry['published']) ||
        parseDate(entry['updated']) ||
        new Date(),
      rawHtml,
      rawContent: entry,
    }
  })
}

export function parseFeed(xml: string): {
  meta: ParsedFeedMeta
  entries: ParsedEntry[]
} {
  const doc = parser.parse(xml)

  // RSS 2.0
  const rss = doc['rss']
  if (rss) {
    const channel = rss['channel'] ?? {}
    const siteUrl = coerceText(channel['link']) || null
    return {
      meta: {
        title: coerceText(channel['title']) || 'Untitled feed',
        siteUrl,
      },
      entries: parseRssItems(channel),
    }
  }

  // Atom 1.0
  const feed = doc['feed']
  if (feed) {
    const siteUrl = extractLink(feed['link']) || null
    return {
      meta: {
        title: coerceText(feed['title']) || 'Untitled feed',
        siteUrl,
      },
      entries: parseAtomEntries(feed),
    }
  }

  throw new Error(
    'URL does not appear to be an RSS or Atom feed. Check the URL and try again.'
  )
}
