import Link from 'next/link'
import type { EntryWithReadState } from '@/lib/db'
import { MarkReadButton } from './MarkReadButton'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function plainTextPreview(html: string | null, length = 160): string {
  if (!html) return ''
  // Strip tags for preview text
  const stripped = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  if (stripped.length <= length) return stripped
  return stripped.slice(0, length).replace(/\s+\S*$/, '') + '…'
}

export function EntryCard({
  entry,
  hasNote = false,
}: {
  entry: EntryWithReadState
  hasNote?: boolean
}) {
  const preview = plainTextPreview(entry.content_readable)

  return (
    <div className={`py-4 ${entry.is_read ? 'opacity-50' : ''}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={`/entries/${entry.id}`}
            className="block font-medium text-zinc-900 dark:text-zinc-50 hover:underline leading-snug"
          >
            {entry.title}
          </Link>
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            {entry.subscription_title}
            {entry.author ? ` · ${entry.author}` : ''}
            {' · '}
            {formatDate(entry.published_at)}
            {hasNote && (
              <span className="ml-2 rounded border border-zinc-300 px-1.5 py-0.5 text-[11px] text-zinc-600 dark:border-zinc-600 dark:text-zinc-300">
                Note
              </span>
            )}
          </p>
          {preview && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {preview}
            </p>
          )}
        </div>
        <div className="shrink-0 pt-0.5">
          <MarkReadButton entryId={entry.id} isRead={entry.is_read} />
        </div>
      </div>
    </div>
  )
}
