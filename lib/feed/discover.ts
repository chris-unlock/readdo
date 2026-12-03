import 'server-only'
import { JSDOM, VirtualConsole } from 'jsdom'
import { fetchUrl, FetchBlockedError, type FetchedResource } from './fetch'
import { parseFeed } from './parse'

export type ResolvedFeed = {
  /** The feed URL to store on the subscription (after discovery, if any). */
  feedUrl: string
  /** The feed document, already fetched under the safe fetch policy. */
  xml: string
}

export const NO_FEED_FOUND =
  "We couldn't find a feed on that page. Try the feed's own URL."

const DISCOVERY_TIMEOUT =
  "That site took too long to respond. Try the feed's own URL."

/** Total time for one discovery, across every request it makes. */
const DISCOVERY_BUDGET_MS = 20_000

/** Advertised feed links tried per page. */
const MAX_LINK_CANDIDATES = 3

/** Tried on the page's origin when no advertised link works. */
const COMMON_FEED_PATHS = ['/feed', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml']

/** Only the <head> matters for feed links; cap what jsdom has to parse. */
const MAX_HTML_SCAN = 512 * 1024

const FEED_LINK_TYPES = new Set(['application/rss+xml', 'application/atom+xml'])

/**
 * Add `https://` to input without a scheme (`example.com`, `example.com/blog`).
 * Input that names a scheme is left alone so the fetch policy can refuse
 * non-HTTP(S) schemes.
 */
export function normalizeInputUrl(input: string): string {
  const trimmed = input.trim()
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (/^(javascript|data|file|mailto|about|blob|vbscript|ftp):/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function isFeed(body: string): boolean {
  try {
    parseFeed(body)
    return true
  } catch {
    return false
  }
}

function looksLikeHtml(res: FetchedResource): boolean {
  if (res.contentType && /\b(text\/html|application\/xhtml\+xml)\b/i.test(res.contentType)) {
    return true
  }
  return /^\s*(<!--[\s\S]*?-->\s*)*(<!doctype\s+html|<html[\s>])/i.test(
    res.body.replace(/^\uFEFF/, '').slice(0, 2048)
  )
}

/**
 * Read RSS/Atom `<link rel="alternate">` URLs from an HTML page, resolved
 * against the page's final URL (and any `<base href>`). jsdom runs no scripts
 * and loads no resources with its default options.
 */
/**
 * Order advertised feeds so the whole-site feed is tried first. Sites (WordPress
 * especially) often list a category or comments feed before the main one, e.g.
 * Jalopnik advertises /category/news/feed/ ahead of /feed/. Comments feeds go
 * last; otherwise the shortest path wins. The sort is stable, so equal paths
 * keep the page's order.
 */
export function rankFeedLinks(urls: string[]): string[] {
  const score = (href: string) => {
    const u = new URL(href)
    const path = u.pathname + u.search
    return [/comment/i.test(path) ? 1 : 0, path.length] as const
  }
  return urls
    .map((href, i) => ({ href, i, s: score(href) }))
    .sort((a, b) => a.s[0] - b.s[0] || a.s[1] - b.s[1] || a.i - b.i)
    .map((x) => x.href)
}

export function findFeedLinks(html: string, pageUrl: string): string[] {
  const headEnd = html.search(/<\/head\s*>/i)
  const scan = headEnd >= 0 ? html.slice(0, headEnd) : html.slice(0, MAX_HTML_SCAN)
  const dom = new JSDOM(scan.slice(0, MAX_HTML_SCAN), {
    url: pageUrl,
    // Default options: no scripts, no subresource loading. Silence CSS noise.
    virtualConsole: new VirtualConsole(),
  })
  try {
    const found: string[] = []
    for (const link of dom.window.document.querySelectorAll('link[rel][href]')) {
      const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/)
      if (!rel.includes('alternate')) continue
      const type = (link.getAttribute('type') ?? '').split(';')[0].trim().toLowerCase()
      if (!FEED_LINK_TYPES.has(type)) continue
      let href: string
      try {
        href = new URL(link.getAttribute('href') ?? '', dom.window.document.baseURI).href
      } catch {
        continue
      }
      if (!found.includes(href)) found.push(href)
    }
    return rankFeedLinks(found)
  } finally {
    dom.window.close()
  }
}

/**
 * Turn what the reader typed into a feed URL and its XML.
 *
 * With `discover: false` (OPML import) the input is fetched as a feed URL and
 * stored as given. With `discover: true` the input may also be a website (or a
 * bare domain): Readdo uses the page's advertised RSS/Atom link, then a short
 * list of common feed paths on the same origin. Every request goes through
 * `fetchUrl`, so discovered links and their redirects get the same checks.
 *
 * The stored URL is the URL that was requested and parsed as a feed (the
 * discovered link, not a redirect target), so adding a site and then the feed
 * link it advertises resolves to the same subscription.
 */
export async function resolveFeed(
  inputUrl: string,
  opts: { discover: boolean; budgetMs?: number }
): Promise<ResolvedFeed> {
  if (!opts.discover) {
    const { body } = await fetchUrl(inputUrl)
    return { feedUrl: inputUrl, xml: body }
  }

  const budget = AbortSignal.timeout(opts.budgetMs ?? DISCOVERY_BUDGET_MS)
  const startUrl = normalizeInputUrl(inputUrl)

  let page: FetchedResource
  try {
    page = await fetchUrl(startUrl, { signal: budget })
  } catch (err) {
    if (budget.aborted) throw new Error(DISCOVERY_TIMEOUT)
    throw err
  }

  if (isFeed(page.body)) return { feedUrl: startUrl, xml: page.body }
  if (!looksLikeHtml(page)) {
    // Not a feed and not a web page: report the parser's own reason.
    parseFeed(page.body)
    throw new Error(NO_FEED_FOUND)
  }

  const tried = new Set<string>([page.finalUrl])
  let blocked: FetchBlockedError | null = null

  async function tryCandidate(url: string): Promise<ResolvedFeed | null> {
    if (tried.has(url)) return null
    tried.add(url)
    if (budget.aborted) throw new Error(DISCOVERY_TIMEOUT)
    try {
      const res = await fetchUrl(url, { signal: budget })
      return isFeed(res.body) ? { feedUrl: url, xml: res.body } : null
    } catch (err) {
      if (budget.aborted) throw new Error(DISCOVERY_TIMEOUT)
      if (err instanceof FetchBlockedError) blocked ??= err
      return null
    }
  }

  const links = findFeedLinks(page.body, page.finalUrl).slice(0, MAX_LINK_CANDIDATES)
  for (const link of links) {
    const found = await tryCandidate(link)
    if (found) return found
  }

  const origin = new URL(page.finalUrl).origin
  for (const path of COMMON_FEED_PATHS) {
    const found = await tryCandidate(new URL(path, origin).href)
    if (found) return found
  }

  // An advertised link to a private or non-HTTP(S) address is refused, and
  // the reader is told why rather than shown a generic "not found".
  if (blocked) throw blocked
  throw new Error(NO_FEED_FOUND)
}
