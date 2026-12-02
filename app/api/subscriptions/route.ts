import { createClient } from '@/lib/supabase/server'
import { createSubscription, getSubscriptions, insertEntries } from '@/lib/db'
import { ingestFeed } from '@/lib/feed/ingest'
import { FetchBlockedError, FetchSizeLimitError } from '@/lib/feed/fetch'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/lib/supabase/types'

type SubRow = Database['public']['Tables']['subscriptions']['Row']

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

  const feedUrl = body.url?.trim()
  if (!feedUrl) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 })
  }

  // Create subscription row first to get the ID for entry insertion
  let subscription: SubRow
  try {
    // Temporarily insert with a placeholder title — we'll update after fetching
    subscription = await createSubscription(supabase, {
      feedUrl,
      title: feedUrl, // placeholder
      siteUrl: null,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (message.includes('duplicate') || message.includes('unique')) {
      return NextResponse.json(
        { error: 'You are already subscribed to this feed.' },
        { status: 409 }
      )
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }

  // Fetch and parse the feed
  try {
    const ingested = await ingestFeed(feedUrl, user.id, subscription.id)

    // Update title and siteUrl with real values from the feed
    await supabase
      .from('subscriptions')
      .update({ title: ingested.title, site_url: ingested.siteUrl })
      .eq('id', subscription.id)

    // Insert entries
    await insertEntries(supabase, ingested.entries)

    return NextResponse.json(
      {
        subscription: { ...subscription, title: ingested.title },
        entryCount: ingested.entries.length,
      },
      { status: 201 }
    )
  } catch (err) {
    // Roll back the subscription row on ingest failure
    await supabase.from('subscriptions').delete().eq('id', subscription.id)

    if (err instanceof FetchBlockedError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    if (err instanceof FetchSizeLimitError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }

    const message = err instanceof Error ? err.message : 'Could not load that feed. Check the URL and try again.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
