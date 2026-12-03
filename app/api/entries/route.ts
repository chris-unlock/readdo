import { createClient } from '@/lib/supabase/server'
import { getEntries } from '@/lib/db'
import { parseSort, SORT_COOKIE } from '@/lib/sort'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const subscriptionId = request.nextUrl.searchParams.get('subscriptionId') ?? undefined
  // ?order=oldest|newest; otherwise the device's saved choice, default newest
  const order = parseSort(
    request.nextUrl.searchParams.get('order') ?? request.cookies.get(SORT_COOKIE)?.value
  )

  try {
    const entries = await getEntries(supabase, {
      subscriptionId,
      unreadOnly: false,
      order,
    })
    return NextResponse.json(entries)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
