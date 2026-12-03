import { createClient } from '@/lib/supabase/server'
import { getEntry, getNote } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { MarkReadButton } from '@/components/MarkReadButton'
import { EntryDetail } from '@/components/EntryDetail'
import { NoteEditor } from '@/components/NoteEditor'
import type { Metadata } from 'next'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  // RLS limits this to entries in the caller's own subscriptions.
  const entry = await getEntry(supabase, id)
  return { title: entry?.title ? `${entry.title} — Readdo` : 'Readdo' }
}

export default async function EntryPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const entry = await getEntry(supabase, id)

  if (!entry) notFound()

  // A notes problem (for example, a database that is still being updated) must
  // never stop the reader from reading the entry itself.
  let note: Awaited<ReturnType<typeof getNote>> = null
  let notesUnavailable = false
  try {
    note = await getNote(supabase, entry.id)
  } catch {
    notesUnavailable = true
  }

  const publishedDate = new Date(entry.published_at).toLocaleDateString(
    undefined,
    { month: 'long', day: 'numeric', year: 'numeric' }
  )

  return (
    <article className="space-y-6">
      {/* Back link */}
      <Link
        href="/"
        className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
      >
        ← Back to queue
      </Link>

      {/* Header */}
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
          {entry.title}
        </h1>
        <p className="text-sm text-zinc-400 dark:text-zinc-500">
          {entry.subscription_title}
          {entry.author ? ` · ${entry.author}` : ''}
          {' · '}
          {publishedDate}
        </p>
        <div className="flex items-center gap-4">
          <a
            href={entry.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center min-h-10 rounded-sm text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            View original ↗
          </a>
          <MarkReadButton entryId={entry.id} isRead={entry.is_read} />
        </div>
      </header>

      {/* Content */}
      <EntryDetail
        contentReadable={entry.content_readable}
        originalLink={entry.link}
        sourceTitle={entry.subscription_title}
      />

      {notesUnavailable ? (
        <p className="mt-10 border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          Notes are unavailable right now. You can keep reading, and your notes are not lost.
        </p>
      ) : (
        <NoteEditor entryId={entry.id} initialBody={note?.body ?? null} />
      )}
    </article>
  )
}
