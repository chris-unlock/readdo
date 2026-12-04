const LINK_CLASS =
  'inline-flex items-center min-h-10 text-sm text-zinc-900 dark:text-zinc-50 underline underline-offset-2 hover:text-zinc-600 dark:hover:text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-sm'

/** "Your data": download everything as JSON, or the notes as Markdown (REQ-EXP-1). */
export function ExportPanel() {
  return (
    <section aria-labelledby="export-heading" className="space-y-2">
      <h2 id="export-heading" className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
        Your data
      </h2>
      <p id="export-hint" className="text-sm text-zinc-600 dark:text-zinc-400">
        The JSON file has your subscriptions, notes and read entries. The Markdown file has your notes only.
      </p>
      <ul className="flex flex-wrap gap-x-6">
        <li>
          <a href="/api/export?format=json" download aria-describedby="export-hint" className={LINK_CLASS}>
            Export all my data (JSON)
          </a>
        </li>
        <li>
          <a href="/api/export?format=markdown" download aria-describedby="export-hint" className={LINK_CLASS}>
            Export my notes (Markdown)
          </a>
        </li>
      </ul>
    </section>
  )
}
