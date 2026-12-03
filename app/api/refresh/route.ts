import { createClient } from '@/lib/supabase/server'
import { refreshAllSubscriptions } from '@/lib/feed/refresh'
import { NextResponse } from 'next/server'

// Refresh-all stops starting new fetches after ~40 s; each fetch is capped at 10 s.
export const maxDuration = 60

/** Refresh the caller's sources that were not refreshed in the last 2 minutes. */
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await refreshAllSubscriptions(supabase, user.id)
    return NextResponse.json(result)
  } catch {
    return NextResponse.json({ error: 'Could not refresh your sources. Try again.' }, { status: 500 })
  }
}
