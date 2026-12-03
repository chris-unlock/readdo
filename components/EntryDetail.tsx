export function EntryDetail({
  contentReadable,
  originalLink,
  sourceTitle,
}: {
  contentReadable: string | null
  originalLink: string
  sourceTitle: string
}) {
  if (!contentReadable || contentReadable.length < 100) {
    return (
      <div className="py-8 text-center space-y-3">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          No readable content was extracted from this feed entry.
        </p>
        <a
          href={originalLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center min-h-10 rounded-md bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
        >
          Read at {sourceTitle} ↗
        </a>
      </div>
    )
  }

  return (
    <div
      className="prose prose-zinc dark:prose-invert max-w-none prose-a:text-zinc-700 dark:prose-a:text-zinc-300 prose-img:rounded-md"
      // Content is sanitized server-side at ingest time (sanitize-html allowlist)
      dangerouslySetInnerHTML={{ __html: contentReadable }}
    />
  )
}
