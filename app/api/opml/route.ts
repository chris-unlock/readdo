import { createClient } from '@/lib/supabase/server'
import { getSubscriptions } from '@/lib/db'
import { subscribeToFeed } from '@/lib/feed/subscribe'
import {
  OPML_MAX_BYTES,
  OpmlError,
  buildOpml,
  importOpmlFeeds,
  parseOpml,
  summarizeImport,
} from '@/lib/opml'

// Import fetches up to 50 feeds; it stops starting new ones after ~40 s.
export const maxDuration = 60

// Room for multipart boundaries and part headers around a 1 MB file.
const MULTIPART_OVERHEAD = 64 * 1024
const TOO_LARGE = 'The file is larger than 1 MB.'

const json = (body: unknown, status = 200) => Response.json(body, { status })

/** GET /api/opml — download the caller's subscriptions as OPML 2.0. */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Unauthorized' }, 401)

  try {
    const subs = await getSubscriptions(supabase)
    return new Response(buildOpml(subs ?? []), {
      headers: {
        'Content-Type': 'text/x-opml; charset=utf-8',
        'Content-Disposition': 'attachment; filename="readdo-subscriptions.opml"',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch {
    return json({ error: 'Could not load your subscriptions.' }, 500)
  }
}

/** Read the request body, refusing anything over `max` bytes without buffering it all. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) return null
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}

/** Extract the OPML text from a multipart `file` field or a raw XML body. */
async function readOpmlText(request: Request): Promise<{ text: string } | { error: string; status: number }> {
  const contentType = request.headers.get('content-type') ?? ''
  const isMultipart = contentType.toLowerCase().startsWith('multipart/form-data')
  const bytes = await readCapped(request, isMultipart ? OPML_MAX_BYTES + MULTIPART_OVERHEAD : OPML_MAX_BYTES)
  if (!bytes) return { error: TOO_LARGE, status: 413 }

  if (!isMultipart) {
    if (bytes.byteLength === 0) return { error: 'Choose an OPML file to import.', status: 400 }
    return { text: new TextDecoder().decode(bytes) }
  }

  let form: FormData
  try {
    form = await new Response(bytes as BodyInit, { headers: { 'content-type': contentType } }).formData()
  } catch {
    return { error: 'Invalid upload.', status: 400 }
  }
  const file = form.get('file')
  if (!file || typeof file === 'string') return { error: 'Choose an OPML file to import.', status: 400 }
  if (file.size > OPML_MAX_BYTES) return { error: TOO_LARGE, status: 413 }
  if (file.size === 0) return { error: 'The file is empty.', status: 400 }
  return { text: await file.text() }
}

/**
 * POST /api/opml — import an OPML file (multipart field `file`, or the raw XML
 * as the body). Responds with one result per feed and a summary count.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Unauthorized' }, 401)

  const body = await readOpmlText(request)
  if ('error' in body) return json({ error: body.error }, body.status)

  let parsed: ReturnType<typeof parseOpml>
  try {
    parsed = parseOpml(body.text)
  } catch (err) {
    const message = err instanceof OpmlError ? err.message : 'Could not read this OPML file.'
    return json({ error: message }, 400)
  }

  let existing: string[]
  try {
    existing = ((await getSubscriptions(supabase)) ?? []).map((s) => s.feed_url)
  } catch {
    return json({ error: 'Could not load your subscriptions.' }, 500)
  }

  const results = await importOpmlFeeds(parsed, existing, async (url) => {
    const outcome = await subscribeToFeed(supabase, user.id, url, { discover: false })
    return outcome.ok
      ? { ok: true, entryCount: outcome.entryCount, title: outcome.subscription.title ?? undefined }
      : outcome
  })

  return json({ results, summary: summarizeImport(results) })
}
