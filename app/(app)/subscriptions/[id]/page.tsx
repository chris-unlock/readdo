import { createClient } from '@/lib/supabase/server'
import { getEntries } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { EntryList } from '@/components/EntryList'

export default async function SubscriptionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('id', id)
    .single() as { data: import('@/lib/supabase/types').Database['public']['Tables']['subscriptions']['Row'] | null, error: unknown }

  if (!sub) notFound()

  const entries = await getEntries(supabase, {
    subscriptionId: id,
    unreadOnly: false,
  })

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/subscriptions"
          className="text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50"
        >
          ← Subscriptions
        </Link>
        <h1 className="mt-2 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          {sub.title}
        </h1>
        {sub.site_url && (
          <a
            href={sub.site_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-zinc-400 dark:text-zinc-500 hover:underline"
          >
            {sub.site_url} ↗
          </a>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-zinc-400 dark:text-zinc-500">No entries yet.</p>
      ) : (
        <EntryList entries={entries} />
      )}
    </div>
  )
}
