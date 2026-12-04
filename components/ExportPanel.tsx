const LINK_CLASS = 'focus-ring inline-flex min-h-10 items-center rounded-[2px] text-link hover:underline'

/** Download everything as JSON, or the notes as Markdown (REQ-EXP-1). */
export function ExportPanel() {
  return (
    <ul aria-label="Export your data" className="flex flex-wrap gap-x-6">
      <li>
        <a href="/api/export?format=json" download className={LINK_CLASS}>
          Export all my data (JSON)
        </a>
      </li>
      <li>
        <a href="/api/export?format=markdown" download className={LINK_CLASS}>
          Export my notes (Markdown)
        </a>
      </li>
    </ul>
  )
}
