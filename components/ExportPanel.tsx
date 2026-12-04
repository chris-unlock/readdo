const LINK_CLASS = 'focus-ring inline-flex min-h-10 items-center rounded-[2px] text-link hover:underline'

/** Downloads: sources as OPML, everything as JSON, notes as Markdown (REQ-EXP-1, REQ-OPML-1). */
export function ExportPanel() {
  return (
    <div>
      <h3 className="font-bold">Export</h3>
      <ul>
        <li>
          <a href="/api/opml" download="readdo-sources.opml" className={LINK_CLASS}>
            Sources (OPML)
          </a>
        </li>
        <li>
          <a href="/api/export?format=json" download className={LINK_CLASS}>
            All my data (JSON)
          </a>
        </li>
        <li>
          <a href="/api/export?format=markdown" download className={LINK_CLASS}>
            My notes (Markdown)
          </a>
        </li>
      </ul>
    </div>
  )
}
