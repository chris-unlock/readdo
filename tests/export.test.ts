import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  EXPORT_VERSION,
  exportNotesMarkdown,
  inlineMarkdown,
  unclosedFence,
  type ExportNote,
  type ReaddoExport,
} from '@/lib/export'

// REQ-EXP-1/2 without a database: the Markdown file's heading structure
// survives hostile feed titles, and signed-out requests never reach a table.
// Ownership against a real database is in tests/export-db.test.ts.

const state = vi.hoisted(() => ({ user: null as { id: string } | null, tablesTouched: [] as string[] }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from(table: string) {
      state.tablesTouched.push(table)
      throw new Error('database must not be reached')
    },
  }),
}))

import { GET } from '@/app/api/export/route'

function note(title: string, body = 'My note.', extra: Partial<ExportNote['entry']> = {}): ExportNote {
  return {
    body,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-02T00:00:00.000Z',
    entry: {
      title,
      link: 'https://example.invalid/post',
      author: null,
      published_at: '2026-11-30T00:00:00.000Z',
      source_title: 'Example source',
      ...extra,
    },
  }
}

function doc(notes: ExportNote[]): ReaddoExport {
  return {
    version: EXPORT_VERSION,
    exported_at: '2026-12-03T00:00:00.000Z',
    account: { email: null },
    subscriptions: [],
    notes,
    read_entries: [],
  }
}

/** ATX headings outside fenced code, the way a CommonMark reader would see them. */
function headings(markdown: string): string[] {
  const out: string[] = []
  let fence: string | null = null
  for (const line of markdown.split('\n')) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (f) {
      if (!fence) fence = f[1]
      else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null
      continue
    }
    if (!fence && /^ {0,3}#{1,6}(\s|$)/.test(line)) out.push(line)
  }
  return out
}

describe('Markdown notes export', () => {
  const hostile = [
    'Line one\n# Injected heading',
    'Carriage\r\n## Injected\rtoo',
    'Unicode line\u2028# separator\u2029## and paragraph separator\u0085# NEL',
    '# Starts like a heading #',
    '[click](javascript:alert(1)) **bold** _em_ `code`',
    '<script>alert(1)</script><img src=x onerror=alert(1)>',
    'Title\n\n```\nfence that never closes',
    'Setext\n===',
    '   \n\t  ',
  ]

  it.each(hostile)('a hostile entry title stays one escaped heading: %j', (title) => {
    const md = exportNotesMarkdown(doc([note(title), note('Next entry')]))
    const hs = headings(md)
    expect(hs).toHaveLength(3)
    expect(hs[0]).toBe('# Readdo notes')
    expect(hs[2]).toBe('## Next entry')
    // The title heading is a single line with no unescaped Markdown or HTML specials.
    expect(hs[1].slice(3)).not.toMatch(/(^|[^\\])[<>[\]`*_#]/)
    expect(md).not.toContain('<script>')
    expect(md.split('\n').filter((l) => /^=+$|^-+$/.test(l))).toEqual([])
  })

  it('note bodies are written verbatim, Markdown included', () => {
    const body = '# My own heading\n\n- a list\n- with **bold** and <b>html</b>\n\n</script> 🙂 \\escaped\n'
    const md = exportNotesMarkdown(doc([note('Entry', body)]))
    expect(md).toContain(body)
  })

  it('a note that leaves a code fence open does not swallow the next section', () => {
    const md = exportNotesMarkdown(doc([note('First', '```js\nconst x = 1'), note('Second')]))
    expect(md).toContain('```js\nconst x = 1')
    expect(headings(md)).toEqual(['# Readdo notes', '## First', '## Second'])
  })

  it('unclosedFence follows CommonMark fence rules', () => {
    expect(unclosedFence('no code')).toBeNull()
    expect(unclosedFence('```\na\n```')).toBeNull()
    expect(unclosedFence('~~~~\na\n~~~')).toBe('~~~~')
    expect(unclosedFence('```\na\n~~~')).toBe('```')
    expect(unclosedFence('``` not `closing`')).toBeNull()
  })

  it('links are autolinks only for http(s); other schemes are escaped text', () => {
    const ok = exportNotesMarkdown(doc([note('A', 'x', { link: 'https://example.invalid/a b>c' })]))
    expect(ok).toContain('- Original: <https://example.invalid/a%20b%3Ec>')
    const bad = exportNotesMarkdown(doc([note('A', 'x', { link: 'javascript:alert(1)' })]))
    expect(bad).toContain('- Original: javascript:alert(1)')
    expect(bad).not.toContain('<javascript')
  })

  it('inlineMarkdown collapses whitespace and escapes specials', () => {
    expect(inlineMarkdown('  a\n\n*b*  ')).toBe('a \\*b\\*')
  })
})

describe('GET /api/export auth', () => {
  beforeEach(() => {
    state.user = null
    state.tablesTouched = []
  })

  it.each(['', '?format=json', '?format=markdown'])('signed out gets 401 for %j', async (query) => {
    const res = await GET(new Request(`http://localhost/api/export${query}`))
    expect(res.status).toBe(401)
    expect(state.tablesTouched).toEqual([])
  })

  it('rejects an unknown format with 400 before touching the database', async () => {
    state.user = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }
    const res = await GET(new Request('http://localhost/api/export?format=csv'))
    expect(res.status).toBe(400)
    expect(state.tablesTouched).toEqual([])
  })
})
