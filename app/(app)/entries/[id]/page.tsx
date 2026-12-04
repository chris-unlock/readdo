import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import {
  adjacentInList,
  getAdjacentEntryIds,
  getEntriesWithNotes,
  getEntry,
  getNextUnreadEntryId,
  getNote,
  getReadEntries,
  type AdjacentEntryIds,
} from '@/lib/db'
import { parseSort, SORT_COOKIE } from '@/lib/sort'
import { EntryDetail } from '@/components/EntryDetail'
import { EntryToolbar } from '@/components/EntryToolbar'
import { NoteEditor } from '@/components/NoteEditor'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Where the reader came from: the queue, one source, or a Read page list. */
type From = { kind: 'queue' } | { kind: 'source'; id: string } | { kind: 'read' } | { kind: 'notes' }

function parseFrom(raw: string | undefined): From {
  if (raw === 'read' || raw === 'notes') return { kind: raw }
  if (raw?.startsWith('source:') && UUID.test(raw.slice(7))) return { kind: 'source', id: raw.slice(7) }
  return { kind: 'queue' }
}

function fromParam(from: From) {
  return from.kind === 'source' ? `source:${from.id}` : from.kind
}

function listHref(from: From) {
  switch (from.kind) {
    case 'source':
      return `/subscriptions/${from.id}`
    case 'read':
      return '/read'
    case 'notes':
      return '/read?filter=notes'
    default:
      return '/'
  }
}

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
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const [{ id }, { from: rawFrom }] = await Promise.all([params, searchParams])
  const from = parseFrom(rawFrom)
  const supabase = await createClient()
  const entry = await getEntry(supabase, id)
  if (!entry) notFound()

  const order = parseSort((await cookies()).get(SORT_COOKIE)?.value)

  // Navigation is a convenience: if a lookup fails, the entry still renders.
  const none: AdjacentEntryIds = { previousId: null, nextId: null }
  const adjacentPromise: Promise<AdjacentEntryIds> =
    from.kind === 'queue'
      ? getAdjacentEntryIds(supabase, entry.id, { list: { kind: 'queue' }, order })
      : from.kind === 'source'
        ? getAdjacentEntryIds(supabase, entry.id, {
            list: { kind: 'source', subscriptionId: from.id },
            order,
          })
        : (from.kind === 'read' ? getReadEntries(supabase) : getEntriesWithNotes(supabase)).then((list) =>
            adjacentInList(
              list.map((e) => e.id),
              entry.id
            )
          )

  // A notes problem must never stop the reader from reading the entry itself.
  const [adjacent, nextUnreadId, noteResult] = await Promise.all([
    adjacentPromise.catch(() => none),
    getNextUnreadEntryId(supabase, entry.id, order).catch(() => null),
    getNote(supabase, entry.id).then(
      (note) => ({ note, unavailable: false }),
      () => ({ note: null, unavailable: true })
    ),
  ])

  const href = (entryId: string | null, f: From = from) =>
    entryId ? `/entries/${entryId}?from=${encodeURIComponent(fromParam(f))}` : null

  const publishedDate = new Date(entry.published_at).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <article className="space-y-4">
      <EntryToolbar
        key={entry.id}
        entryId={entry.id}
        isRead={entry.is_read}
        listHref={listHref(from)}
        previousHref={href(adjacent.previousId)}
        nextHref={href(adjacent.nextId)}
        nextUnreadHref={href(nextUnreadId, { kind: 'queue' })}
        originalUrl={entry.link}
      />

      <header className="space-y-1">
        <h1 className="text-2xl font-bold leading-snug">
          <a
            href={entry.link}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring rounded-[2px] text-link hover:underline"
          >
            {entry.title}
          </a>
        </h1>
        <p className="text-muted">
          {entry.subscription_title}
          {entry.author ? ` · ${entry.author}` : ''}
          {' · '}
          {publishedDate}
        </p>
      </header>

      <EntryDetail
        contentReadable={entry.content_readable}
        originalLink={entry.link}
        sourceTitle={entry.subscription_title}
      />

      {noteResult.unavailable ? (
        <p className="mt-10 border-t border-rule pt-6 text-muted">Notes are unavailable right now.</p>
      ) : (
        <NoteEditor entryId={entry.id} initialBody={noteResult.note?.body ?? null} />
      )}
    </article>
  )
}
