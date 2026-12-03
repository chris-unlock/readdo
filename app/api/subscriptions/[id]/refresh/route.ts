import { createClient } from '@/lib/supabase/server'
import { refreshOwnSubscription } from '@/lib/feed/refresh'
import { NextResponse } from 'next/server'

export const maxDuration = 30

/** Refresh one of the caller's sources now, regardless of when it was last refreshed. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  let outcome
  try {
    outcome = await refreshOwnSubscription(supabase, user.id, id)
  } catch {
    return NextResponse.json({ error: 'Could not refresh this source. Try again.' }, { status: 500 })
  }
  if (!outcome) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // A failed feed fetch is a normal result for the reader, not a server error.
  if (!outcome.ok) {
    return NextResponse.json({ newEntries: 0, refreshed: 0, failed: 1, error: outcome.error })
  }
  return NextResponse.json({ newEntries: outcome.newEntries, refreshed: 1, failed: 0 })
}
