import 'server-only'
import { Readability } from '@mozilla/readability'
import { JSDOM } from 'jsdom'
import sanitizeHtml from 'sanitize-html'

const ALLOW_TAGS: sanitizeHtml.IOptions['allowedTags'] = [
  // Block
  'p', 'div', 'blockquote', 'pre', 'code',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'br', 'hr',
  // Inline
  'a', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins',
  'code', 'kbd', 'samp', 'mark', 'abbr', 'cite',
  'sup', 'sub',
  // Media
  'img',
]

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOW_TAGS,
  allowedAttributes: {
    a: ['href', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan', 'scope'],
    abbr: ['title'],
  },
  allowedSchemes: ['http', 'https'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
    // No data URIs in images
  },
  disallowedTagsMode: 'discard',
  // Strip event handlers and javascript: hrefs
  allowedScriptDomains: [],
  allowedScriptHostnames: [],
}

function sanitize(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS)
}

export function extractReadable(
  rawHtml: string | null,
  entryUrl: string
): string | null {
  if (!rawHtml) return null

  try {
    // Wrap in a full document so Readability has proper context
    const dom = new JSDOM(
      `<!DOCTYPE html><html><head></head><body>${rawHtml}</body></html>`,
      { url: entryUrl || 'https://example.com' }
    )

    const reader = new Readability(dom.window.document, {
      keepClasses: false,
    })
    const article = reader.parse()

    if (article?.content && article.content.length > 100) {
      return sanitize(article.content)
    }
  } catch {
    // Readability failed — fall through to sanitized raw HTML
  }

  // Fallback: sanitize the raw HTML directly
  const fallback = sanitize(rawHtml)
  return fallback.length > 20 ? fallback : null
}
