import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getEntriesWithNotes, getReadEntries } from '@/lib/db'
import { EntryList } from '@/components/EntryList'

export const metadata = { title: 'Read — Readdo' }

export default async function ReadPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const { filter } = await searchParams
  const withNotes = filter === 'notes'

  const supabase = await createClient()
  const entries = withNotes
    ? await getEntriesWithNotes(supabase)
    : await getReadEntries(supabase)

  const filterClass = (active: boolean) =>
    `inline-flex items-center min-h-10 rounded-full px-3 py-1 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
      active
        ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900'
        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50'
    }`

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Read</h1>
        <nav aria-label="Read filters" className="flex gap-2">
          <Link
            href="/read"
            aria-current={withNotes ? undefined : 'page'}
            className={filterClass(!withNotes)}
          >
            All read
          </Link>
          <Link
            href="/read?filter=notes"
            aria-current={withNotes ? 'page' : undefined}
            className={filterClass(withNotes)}
          >
            With notes
          </Link>
        </nav>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {withNotes
            ? 'Entries you have written a note on, most recently edited first.'
            : 'Entries you have marked read, most recently read first.'}
        </p>
      </div>

      {entries.length === 0 ? (
        <p className="py-8 text-sm text-zinc-500 dark:text-zinc-400">
          {withNotes
            ? 'No notes yet. Notes you write on entries will appear here.'
            : 'Nothing here yet. Entries you mark read will appear here.'}
        </p>
      ) : (
        <EntryList entries={entries} />
      )}
    </div>
  )
}
