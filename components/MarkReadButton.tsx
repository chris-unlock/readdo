'use client'

import { useReadState } from './useReadState'

/** Read / unread checkbox for the entry page. Optimistic; see useReadState. */
export function MarkReadButton({ entryId, isRead }: { entryId: string; isRead: boolean }) {
  const { read, toggle, message } = useReadState(entryId, isRead)
  return (
    <ReadCheckbox read={read} onToggle={toggle} message={message} />
  )
}

export function ReadCheckbox({
  read,
  onToggle,
  message,
  label = 'Read',
  context,
}: {
  read: boolean
  onToggle: () => void
  message: string
  label?: string
  /** Extra words for screen readers, e.g. the entry title. */
  context?: string
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <label title="Read / unread (m)" className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-muted select-none">
        <input
          type="checkbox"
          checked={read}
          onChange={onToggle}
          className="focus-ring size-4 accent-[var(--link)]"
        />
        {label}
        {context && <span className="sr-only">: {context}</span>}
      </label>
      <span role="status" className="text-danger">
        {message}
      </span>
    </span>
  )
}
