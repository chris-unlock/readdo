import { createClient } from '@/lib/supabase/server'
import { getSubscriptions } from '@/lib/db'
import { subscribeToFeed } from '@/lib/feed/subscribe'
import { NextResponse, type NextRequest } from 'next/server'

// Website discovery can make several fetches (20 s budget in lib/feed/discover.ts).
export const maxDuration = 30

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const subs = await getSubscriptions(supabase)
    return NextResponse.json(subs)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { url?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const inputUrl = body.url?.trim()
  if (!inputUrl) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 })
  }

  const outcome = await subscribeToFeed(supabase, user.id, inputUrl, { discover: true })
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status })
  }
  return NextResponse.json(
    { subscription: outcome.subscription, entryCount: outcome.entryCount },
    { status: 201 }
  )
}
