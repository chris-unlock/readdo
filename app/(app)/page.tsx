import { createClient } from '@/lib/supabase/server'
import { getEntries } from '@/lib/db'
import { EntryList } from '@/components/EntryList'
import { CaughtUp } from '@/components/CaughtUp'
import { EmptyLibrary } from '@/components/EmptyLibrary'
import Link from 'next/link'

export const metadata = { title: 'Readdo' }

export default async function QueuePage() {
  const supabase = await createClient()
  const entries = await getEntries(supabase, { unreadOnly: true })

  if (entries.length === 0) {
    // Check if user has any subscriptions at all
    const { data: subs } = await supabase.from('subscriptions').select('id').limit(1)
    const hasSubs = (subs?.length ?? 0) > 0

    if (!hasSubs) return <EmptyLibrary />
    return <CaughtUp />
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Unread{' '}
          <span className="text-zinc-400 dark:text-zinc-500 font-normal text-base">
            ({entries.length})
          </span>
        </h1>
        <Link
          href="/subscriptions"
          className="text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
        >
          Manage subscriptions →
        </Link>
      </div>
      <EntryList entries={entries} />
    </div>
  )
}
