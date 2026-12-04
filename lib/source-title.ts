/**
 * Short display name for a source. Feeds often title themselves
 * "Site Name - tagline" (Jalopnik: "Jalopnik - Obsessed with the culture of
 * cars"). The name is shortened only when the part before the separator
 * matches the site's own host name, so a title like "Notes - On Writing" from
 * an unrelated domain is left alone. Anything uncertain keeps the full title.
 */
const SEPARATORS = [' - ', ' – ', ' — ', ' | ', ' :: ', ': ']

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Host labels worth matching: "www.jalopnik.com" -> ["jalopnik"], "blog.example.co.uk" -> ["blog", "example"]. */
function hostWords(url: string | null | undefined): string[] {
  if (!url) return []
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return []
  }
  const ignore = new Set(['www', 'feeds', 'feed', 'rss', 'blog', 'com', 'org', 'net', 'co', 'uk', 'io', 'app', 'dev', 'substack', 'medium', 'feedburner', 'feedproxy', 'google'])
  return host.split('.').filter((label) => label.length >= 3 && !ignore.has(label))
}

export function displaySourceTitle(title: string, ...urls: (string | null | undefined)[]): string {
  const full = title.trim()
  const words = urls.flatMap(hostWords)
  if (words.length === 0) return full
  for (const sep of SEPARATORS) {
    const at = full.indexOf(sep)
    if (at <= 0) continue
    const head = full.slice(0, at).trim()
    const key = letters(head)
    if (key.length < 3) continue
    // "Jalopnik" vs jalopnik; "The Verge" vs theverge; "Daring Fireball" vs daringfireball.
    if (words.some((w) => w === key || w === key.replace(/^the/, '') || key === w.replace(/^the/, ''))) {
      return head
    }
  }
  return full
}
