import { createClient } from '@/lib/supabase/server'
import { MARK_ALL_READ_LIMIT, markEntriesRead, type MarkAllReadTarget } from '@/lib/db'
import { NextResponse } from 'next/server'

// POST /api/entries/read-all
//   { entryIds: string[] }   (1..500 ids) marks those entries, queue view
//   { subscriptionId: string }            marks every entry of that source
// Response: { marked: number } (entries newly marked read).
// Only the caller's own entries are ever marked (REQ-Q-2).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function parseBody(body: unknown): MarkAllReadTarget | string {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Invalid request body'
  const { entryIds, subscriptionId } = body as Record<string, unknown>
  if (entryIds !== undefined && subscriptionId !== undefined) {
    return 'Send either entryIds or subscriptionId, not both'
  }
  if (entryIds !== undefined) {
    if (!Array.isArray(entryIds) || entryIds.length === 0) {
      return 'entryIds must be a non-empty array'
    }
    if (entryIds.length > MARK_ALL_READ_LIMIT) {
      return `At most ${MARK_ALL_READ_LIMIT} entries per request`
    }
    if (!entryIds.every((id) => typeof id === 'string' && UUID.test(id))) {
      return 'entryIds must be entry ids'
    }
    return { entryIds: entryIds as string[] }
  }
  if (subscriptionId !== undefined) {
    if (typeof subscriptionId !== 'string' || !UUID.test(subscriptionId)) {
      return 'subscriptionId must be a subscription id'
    }
    return { subscriptionId }
  }
  return 'Send entryIds or subscriptionId'
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const target = parseBody(body)
  if (typeof target === 'string') {
    return NextResponse.json({ error: target }, { status: 400 })
  }

  if ('subscriptionId' in target) {
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('id', target.subscriptionId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!sub) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  try {
    const marked = await markEntriesRead(supabase, target)
    return NextResponse.json({ marked })
  } catch (err) {
    console.error('read-all failed', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Could not mark entries read' }, { status: 500 })
  }
}
