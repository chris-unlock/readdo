import { createClient } from '@/lib/supabase/server'
import { collectExport, exportDate, exportJson, exportNotesMarkdown } from '@/lib/export'

const json = (body: unknown, status = 200) => Response.json(body, { status })

/**
 * GET /api/export?format=json|markdown — download the caller's data
 * (REQ-EXP-1/2). JSON (default) has subscriptions, notes and read entries;
 * Markdown has the notes only.
 */
export async function GET(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Unauthorized' }, 401)

  const format = new URL(request.url).searchParams.get('format') ?? 'json'
  if (format !== 'json' && format !== 'markdown') {
    return json({ error: 'Unknown format. Use json or markdown.' }, 400)
  }

  const now = new Date()
  let data: Awaited<ReturnType<typeof collectExport>>
  try {
    data = await collectExport(supabase, user, now)
  } catch {
    // Nothing from the failed query or the rows is logged or returned.
    return json({ error: 'Could not prepare your export. Try again.' }, 500)
  }

  const date = exportDate(now)
  const [body, contentType, filename] =
    format === 'markdown'
      ? [exportNotesMarkdown(data), 'text/markdown; charset=utf-8', `readdo-notes-${date}.md`]
      : [exportJson(data), 'application/json; charset=utf-8', `readdo-export-${date}.json`]

  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
