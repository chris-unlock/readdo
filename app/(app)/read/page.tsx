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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">{withNotes ? 'Notes' : 'Read'}</h1>
        <nav aria-label="Read filters" className="inline-flex">
          <Link
            href="/read"
            aria-current={withNotes ? undefined : 'page'}
            className={`btn focus-ring ${withNotes ? '' : 'bg-chrome font-bold'}`}
          >
            All read
          </Link>
          <Link
            href="/read?filter=notes"
            aria-current={withNotes ? 'page' : undefined}
            className={`btn focus-ring -ml-px ${withNotes ? 'bg-chrome font-bold' : ''}`}
          >
            With notes
          </Link>
        </nav>
      </div>
      {entries.length === 0 ? (
        <p className="py-8 text-muted">{withNotes ? 'No notes yet.' : 'Nothing read yet.'}</p>
      ) : (
        <EntryList entries={entries} from={withNotes ? 'notes' : 'read'} dayHeadings={false} />
      )}
    </div>
  )
}