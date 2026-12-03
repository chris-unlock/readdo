import { createClient } from '@/lib/supabase/server'
import { deleteNote, getNote, upsertNote } from '@/lib/db'
import { NOTE_MAX_LENGTH, noteLength } from '@/lib/notes'
import { NextResponse } from 'next/server'

type Context = { params: Promise<{ id: string }> }
type Client = Awaited<ReturnType<typeof createClient>>

const json = (body: unknown, status = 200) => NextResponse.json(body, { status })

/**
 * Shared gate for every method: a session is required, and the entry must be
 * visible to that session. Row-level security hides other users' entries, so
 * "not yours" and "does not exist" give the same 404 and reveal nothing.
 */
async function authorize(
  params: Context['params']
): Promise<{ supabase: Client; entryId: string } | { response: NextResponse }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { response: json({ error: 'Unauthorized' }, 401) }

  const { id } = await params
  const { data, error } = await supabase
    .from('feed_entries')
    .select('id')
    .eq('id', id)
    .maybeSingle()

  // 22P02: the id is not a valid uuid, which is also just "not found" to the caller
  if (error && error.code !== '22P02') {
    return { response: json({ error: 'Could not check that entry.' }, 500) }
  }
  if (!data) return { response: json({ error: 'Not found' }, 404) }

  return { supabase, entryId: data.id }
}

const toResponse = (note: { body: string; updated_at: string } | null) =>
  json({ note: note ? { body: note.body, updatedAt: note.updated_at } : null })

const failure = (err: unknown) =>
  json({ error: err instanceof Error ? err.message : String(err) }, 500)

export async function GET(_req: Request, { params }: Context) {
  const auth = await authorize(params)
  if ('response' in auth) return auth.response

  try {
    return toResponse(await getNote(auth.supabase, auth.entryId))
  } catch (err) {
    return failure(err)
  }
}

export async function PUT(request: Request, { params }: Context) {
  const auth = await authorize(params)
  if ('response' in auth) return auth.response

  let payload: { body?: unknown }
  try {
    payload = await request.json()
  } catch {
    return json({ error: 'Invalid request body' }, 400)
  }

  const body = payload?.body
  if (typeof body !== 'string') {
    return json({ error: 'body must be a string' }, 400)
  }

  try {
    // Saving nothing means no note. The database never stores an empty note.
    if (body.trim() === '') {
      await deleteNote(auth.supabase, auth.entryId)
      return toResponse(null)
    }

    if (body.includes('\u0000')) {
      return json({ error: 'Notes cannot contain null characters.' }, 400)
    }
    if (noteLength(body) > NOTE_MAX_LENGTH) {
      return json({ error: 'Notes can be up to 20,000 characters.' }, 400)
    }

    // Stored exactly as typed: no trimming, no line-ending changes.
    const updatedAt = await upsertNote(auth.supabase, auth.entryId, body)
    return toResponse({ body, updated_at: updatedAt })
  } catch (err) {
    return failure(err)
  }
}

export async function DELETE(_req: Request, { params }: Context) {
  const auth = await authorize(params)
  if ('response' in auth) return auth.response

  try {
    await deleteNote(auth.supabase, auth.entryId)
    return toResponse(null)
  } catch (err) {
    return failure(err)
  }
}
