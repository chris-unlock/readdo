import 'server-only'
import { XMLParser, XMLValidator } from 'fast-xml-parser'

// ─── Limits ──────────────────────────────────────────────────────────────────

/** Largest OPML file accepted for import (REQ-OPML-2). */
export const OPML_MAX_BYTES = 1024 * 1024
/** Most new feeds subscribed per imported file (REQ-OPML-3). */
export const OPML_IMPORT_LIMIT = 50
/** Feeds fetched at the same time during import. */
export const OPML_IMPORT_CONCURRENCY = 4
/** Stop starting new feeds after this long, so the request ends inside maxDuration. */
export const OPML_IMPORT_DEADLINE_MS = 40_000

// ─── Types ───────────────────────────────────────────────────────────────────

export type OpmlFeed = { title: string; url: string }
export type OpmlSkipped = { title: string; url: string; reason: string }

export type OpmlResultStatus = 'added' | 'already_subscribed' | 'failed' | 'skipped' | 'not_attempted'

export type OpmlResult = {
  title: string
  url: string
  status: OpmlResultStatus
  /** Reader-facing detail: failure reason, skip reason or why it was not attempted. */
  message?: string
  entryCount?: number
}

export type OpmlImportSummary = Record<OpmlResultStatus, number>

export class OpmlError extends Error {}

// ─── Parsing ─────────────────────────────────────────────────────────────────

// Entity processing stays off: the parser never expands entities or reads
// external resources (REQ-OPML-5). The five predefined XML entities and
// numeric references are decoded by hand below, nothing else.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  allowBooleanAttributes: true,
  processEntities: false,
  htmlEntities: false,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === 'outline',
})

const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodeXmlText(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, ref: string) => {
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10)
      if (!Number.isFinite(code) || code < 1 || code > 0x10ffff) return match
      try {
        return String.fromCodePoint(code)
      } catch {
        return match
      }
    }
    return NAMED_ENTITIES[ref] ?? match
  })
}

/** Read an attribute by name, ignoring case (`xmlUrl`, `xmlurl`, `XMLURL`). */
function attr(node: Record<string, unknown>, name: string): string {
  const wanted = `@_${name}`.toLowerCase()
  for (const key of Object.keys(node)) {
    if (key.toLowerCase() === wanted) {
      const v = node[key]
      return typeof v === 'string' ? decodeXmlText(v).trim() : ''
    }
  }
  return ''
}

/** Canonical form used for de-duplication and the "already subscribed" check. */
export function normalizeFeedUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    url.hash = ''
    return url.href
  } catch {
    return null
  }
}

/**
 * Parse an OPML document into a flat, de-duplicated list of HTTP(S) feeds plus
 * the outlines that were skipped. Folders are flattened. Throws `OpmlError`
 * with a reader-facing message when the file cannot be used at all.
 */
export function parseOpml(text: string): { feeds: OpmlFeed[]; skipped: OpmlSkipped[] } {
  const xml = text.replace(/^\uFEFF/, '')
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new OpmlError('This file declares a DOCTYPE or entities, which Readdo does not accept. Export it again without them.')
  }
  if (XMLValidator.validate(xml) !== true) {
    throw new OpmlError('This file is not valid XML.')
  }
  const doc = parser.parse(xml) as Record<string, unknown>
  const opml = doc['opml'] as Record<string, unknown> | undefined
  if (!opml || typeof opml !== 'object') {
    throw new OpmlError('This file is not an OPML document.')
  }
  const body = opml['body']

  const feeds: OpmlFeed[] = []
  const skipped: OpmlSkipped[] = []
  const seen = new Set<string>()

  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue
      const n = node as Record<string, unknown>
      const children = n['outline']
      const rawUrl = attr(n, 'xmlUrl')
      const title = attr(n, 'title') || attr(n, 'text')

      if (rawUrl) {
        const url = normalizeFeedUrl(rawUrl)
        if (!url) {
          skipped.push({ title: title || rawUrl, url: rawUrl, reason: 'Not an http or https feed URL.' })
        } else if (!seen.has(url)) {
          seen.add(url)
          feeds.push({ title: title || url, url })
        }
      } else if (!Array.isArray(children)) {
        // A leaf outline with no feed URL: nothing to subscribe to.
        skipped.push({ title: title || '(untitled outline)', url: '', reason: 'No feed URL.' })
      }
      walk(children)
    }
  }
  if (body && typeof body === 'object') walk((body as Record<string, unknown>)['outline'])

  return { feeds, skipped }
}

// ─── Import ──────────────────────────────────────────────────────────────────

export type SubscribeFn = (
  url: string
) => Promise<{ ok: true; entryCount: number; title?: string } | { ok: false; status: number; error: string }>

/**
 * Subscribe to the new feeds in a parsed OPML file. Feeds already in the
 * library are reported and never fetched. At most `limit` feeds are attempted,
 * `concurrency` at a time, and no new feed starts after `deadlineMs`.
 */
export async function importOpmlFeeds(
  parsed: { feeds: OpmlFeed[]; skipped: OpmlSkipped[] },
  existingFeedUrls: Iterable<string>,
  subscribe: SubscribeFn,
  opts: { limit?: number; concurrency?: number; deadlineMs?: number; now?: () => number } = {}
): Promise<OpmlResult[]> {
  const limit = opts.limit ?? OPML_IMPORT_LIMIT
  const concurrency = Math.max(1, opts.concurrency ?? OPML_IMPORT_CONCURRENCY)
  const deadlineMs = opts.deadlineMs ?? OPML_IMPORT_DEADLINE_MS
  const now = opts.now ?? Date.now
  const started = now()

  const existing = new Set<string>()
  for (const u of existingFeedUrls) {
    const n = normalizeFeedUrl(u)
    if (n) existing.add(n)
  }

  const results: OpmlResult[] = []
  const queue: { index: number; feed: OpmlFeed }[] = []

  for (const feed of parsed.feeds) {
    if (existing.has(feed.url)) {
      results.push({ title: feed.title, url: feed.url, status: 'already_subscribed' })
    } else if (queue.length < limit) {
      queue.push({ index: results.length, feed })
      results.push({ title: feed.title, url: feed.url, status: 'not_attempted' })
    } else {
      results.push({
        title: feed.title,
        url: feed.url,
        status: 'not_attempted',
        message: `Over the limit of ${limit} new feeds per import. Import the file again to continue.`,
      })
    }
  }

  let next = 0
  const worker = async () => {
    while (next < queue.length) {
      const item = queue[next++]
      const result = results[item.index]
      if (now() - started >= deadlineMs) {
        result.message = 'Out of time. Import the file again to continue.'
        continue
      }
      try {
        const outcome = await subscribe(item.feed.url)
        if (outcome.ok) {
          result.status = 'added'
          result.entryCount = outcome.entryCount
          if (outcome.title) result.title = outcome.title
        } else if (outcome.status === 409) {
          result.status = 'already_subscribed'
        } else {
          result.status = 'failed'
          result.message = outcome.error
        }
      } catch (err) {
        result.status = 'failed'
        result.message = err instanceof Error ? err.message : 'Could not load that feed.'
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker))

  for (const s of parsed.skipped) {
    results.push({ title: s.title, url: s.url, status: 'skipped', message: s.reason })
  }
  return results
}

export function summarizeImport(results: OpmlResult[]): OpmlImportSummary {
  const summary: OpmlImportSummary = { added: 0, already_subscribed: 0, failed: 0, skipped: 0, not_attempted: 0 }
  for (const r of results) summary[r.status]++
  return summary
}

// ─── Export ──────────────────────────────────────────────────────────────────

/** Escape text for an XML attribute or element, dropping characters XML forbids. */
export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\t/g, '&#9;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;')
}

export type ExportableSubscription = { feed_url: string; title: string | null; site_url: string | null }

/** Build an OPML 2.0 document of the reader's subscriptions (REQ-OPML-1). */
export function buildOpml(subscriptions: ExportableSubscription[], createdAt: Date = new Date()): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    '    <title>Readdo subscriptions</title>',
    `    <dateCreated>${createdAt.toUTCString()}</dateCreated>`,
    '  </head>',
    '  <body>',
  ]
  for (const s of subscriptions) {
    const title = escapeXml(s.title || s.feed_url)
    let line = `    <outline type="rss" text="${title}" title="${title}" xmlUrl="${escapeXml(s.feed_url)}"`
    if (s.site_url) line += ` htmlUrl="${escapeXml(s.site_url)}"`
    lines.push(line + '/>')
  }
  lines.push('  </body>', '</opml>', '')
  return lines.join('\n')
}
