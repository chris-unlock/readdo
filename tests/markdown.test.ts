import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '@/lib/markdown'

// Tags the renderer is allowed to produce for ordinary Markdown.
const ALLOWED_TAGS = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'strong', 'em', 'code',
  'pre', 'blockquote', 'a', 'br', 'hr', 's', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
])

function tagsIn(html: string): string[] {
  return [...html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1].toLowerCase())
}

function openingTags(html: string): string[] {
  return html.match(/<[a-zA-Z][^>]*>/g) ?? []
}

/** Properties that must hold for ANY input, however hostile. */
function expectInert(html: string) {
  // Only expected tags appear; anything else was escaped to text.
  for (const tag of tagsIn(html)) expect(ALLOWED_TAGS.has(tag), `unexpected <${tag}>`).toBe(true)

  for (const tag of openingTags(html)) {
    // No event-handler or style attributes on any tag.
    expect(tag).not.toMatch(/\s(on\w+|style|srcdoc|formaction)\s*=/i)
    // Every href is a permitted scheme.
    for (const href of tag.matchAll(/\shref="([^"]*)"/gi)) {
      expect(href[1]).toMatch(/^(https?:|mailto:)/i)
    }
    // Nothing in a tag loads a resource.
    expect(tag).not.toMatch(/\ssrc\s*=/i)
  }
}

const HOSTILE_INPUTS = [
  '<script>alert(1)</script>',
  '<SCRIPT SRC=//evil.example/x.js></SCRIPT>',
  '<img src=x onerror=alert(1)>',
  '<img src="x" onerror="alert(1)">',
  '<svg onload=alert(1)>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<a href="javascript:alert(1)">click</a>',
  '<body onload=alert(1)>',
  '<details open ontoggle=alert(1)>',
  '<style>@import "https://evil.example/x.css";</style>',
  '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  '[x](javascript:alert(1))',
  '[x](JaVaScRiPt:alert(1))',
  '[x](java\nscript:alert(1))',
  '[x](  javascript:alert(1))',
  '[x](&#106;avascript:alert(1))',
  '[x](data:text/html,<script>alert(1)</script>)',
  '[x](vbscript:msgbox(1))',
  '[x](file:///etc/passwd)',
  '[x](/relative/path)',
  '[x](//evil.example/protocol-relative)',
  '[x]: javascript:alert(1)\n\n[x]',
  '<javascript:alert(1)>',
  '![alt](https://tracker.example/pixel.png)',
  '![alt](javascript:alert(1))',
  '`<script>alert(1)</script>`',
  '```html\n<script>alert(1)</script>\n```',
  '    <script>alert(1)</script>',
  '> <img src=x onerror=alert(1)>',
  '- <img src=x onerror=alert(1)>',
  '**<img src=x onerror=alert(1)>**',
  '[<img src=x onerror=alert(1)>](https://example.com)',
  '[x](https://example.com "title\" onmouseover=\"alert(1)")',
  '[x](https://example.com" onmouseover="alert(1))',
  'https://example.com/"onmouseover="alert(1)',
  'www.example.com/<script>alert(1)</script>',
  'a@b.example"onmouseover="alert(1)',
]

describe('renderMarkdown: hostile input', () => {
  it.each(HOSTILE_INPUTS.map((input) => [JSON.stringify(input), input]))(
    'stays inert for %s',
    (_label, input) => {
      expectInert(renderMarkdown(input))
    }
  )

  it('shows raw HTML as visible text instead of running it', () => {
    const html = renderMarkdown('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toMatch(/<script/i)
  })

  it('escapes HTML inside code spans and fenced blocks', () => {
    expect(renderMarkdown('`<b>x</b>`')).toContain('&lt;b&gt;')
    expect(renderMarkdown('```\n<script>1</script>\n```')).toContain('&lt;script&gt;')
  })

  it('does not turn dangerous schemes into links', () => {
    for (const md of [
      '[x](javascript:alert(1))',
      '[x](data:text/html;base64,PHNjcmlwdD4=)',
      '[x](vbscript:msgbox(1))',
    ]) {
      const html = renderMarkdown(md)
      expect(html).not.toContain('<a')
      expect(html).not.toContain('href')
    }
  })

  it('does not render images, so a note cannot trigger a request to another server', () => {
    const html = renderMarkdown('![pixel](https://tracker.example/p.png)')
    expect(html).not.toMatch(/<img/i)
    expect(html).not.toMatch(/\ssrc=/i)
  })
})

describe('renderMarkdown: links', () => {
  it('links http, https and mailto, opening safely in a new tab', () => {
    for (const url of ['https://example.com/a?b=1', 'http://example.com', 'mailto:me@example.com']) {
      const html = renderMarkdown(`[link](${url})`)
      expect(html).toContain(`href="${url}"`)
      expect(html).toContain('target="_blank"')
      expect(html).toMatch(/rel="[^"]*noopener[^"]*"/)
      expect(html).toMatch(/rel="[^"]*noreferrer[^"]*"/)
      expect(html).toMatch(/rel="[^"]*nofollow[^"]*"/)
    }
  })

  it('turns bare URLs into safe links', () => {
    const html = renderMarkdown('see https://example.com/page for more')
    expect(html).toContain('href="https://example.com/page"')
    expect(html).toContain('noopener')
  })
})

describe('renderMarkdown: ordinary Markdown', () => {
  it('renders headings, emphasis, lists, quotes and code', () => {
    const html = renderMarkdown(
      ['# Title', '', '**bold** and *italic*', '', '- one', '- two', '', '> quoted', '', '```', 'code', '```'].join('\n')
    )
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>italic</em>')
    expect(html).toContain('<ul>')
    expect(html).toContain('<li>one</li>')
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<pre><code>')
  })

  it('keeps a single Enter as a line break', () => {
    expect(renderMarkdown('first line\nsecond line')).toBe('<p>first line<br>\nsecond line</p>\n')
  })

  it('returns an empty string for empty input', () => {
    expect(renderMarkdown('')).toBe('')
  })

  it('keeps ordinary prose readable, including ampersands and quotes', () => {
    const html = renderMarkdown('Tom & Jerry said "hi" <3')
    expect(html).toContain('Tom &amp; Jerry')
    expect(html).toContain('&lt;3')
  })
})
