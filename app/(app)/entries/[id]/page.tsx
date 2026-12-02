import { createClient } from '@/lib/supabase/server'
import { getEntry } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { MarkReadButton } from '@/components/MarkReadButton'
import { EntryDetail } from '@/components/EntryDetail'

export default async function EntryPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const entry = await getEntry(supabase, id)

  if (!entry) notFound()

  const publishedDate = new Date(entry.published_at).toLocaleDateString(
    undefined,
    { month: 'long', day: 'numeric', year: 'numeric' }
  )

  return (
    <article className="space-y-6">
      {/* Back link */}
      <Link
        href="/"
        className="text-sm text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50"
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
            className="text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 underline-offset-2 hover:underline"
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
    </article>
  )
}
