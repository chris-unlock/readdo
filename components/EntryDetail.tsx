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
      <p className="py-8">
        <a
          href={originalLink}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary focus-ring whitespace-normal break-words text-left"
        >
          Read at {sourceTitle}
        </a>
      </p>
    )
  }

  return (
    <div
      className="article-body"
      // Content is sanitized server-side at ingest time (sanitize-html allowlist)
      dangerouslySetInnerHTML={{ __html: contentReadable }}
    />
  )
}
