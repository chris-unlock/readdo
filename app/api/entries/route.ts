import { createClient } from '@/lib/supabase/server'
import { getEntries } from '@/lib/db'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const subscriptionId = request.nextUrl.searchParams.get('subscriptionId') ?? undefined

  try {
    const entries = await getEntries(supabase, {
      subscriptionId,
      unreadOnly: false,
    })
    return NextResponse.json(entries)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
