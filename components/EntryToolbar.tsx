'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { confirmLeaveWithUnsavedNote, isShortcutEvent } from '@/lib/keys'
import { useReadState } from './useReadState'
import { ReadCheckbox } from './MarkReadButton'

/**
 * Reading-view controls and keys (REQ-KB-2, REQ-NEXT-1): j / k next and
 * previous in the list the reader came from, m read / unread, n mark read and
 * open the next unread, v original, u back to the list.
 */
export function EntryToolbar({
  entryId,
  isRead,
  listHref,
  previousHref,
  nextHref,
  nextUnreadHref,
  originalUrl,
}: {
  entryId: string
  isRead: boolean
  listHref: string
  previousHref: string | null
  nextHref: string | null
  /** Null when no unread entry is left: "Mark read and next" goes to the caught-up queue. */
  nextUnreadHref: string | null
  originalUrl: string
}) {
  const router = useRouter()
  const { read, toggle, markRead, message } = useReadState(entryId, isRead)
  const [advanceMessage, setAdvanceMessage] = useState('')
  const [advancing, setAdvancing] = useState(false)

  async function markReadAndNext() {
    if (advancing || !confirmLeaveWithUnsavedNote()) return
    setAdvancing(true)
    setAdvanceMessage('')
    // Waits for any read / unread request in flight, so the two never race.
    if (!(await markRead())) {
      setAdvanceMessage('Could not mark as read. Try again.')
      setAdvancing(false)
      return
    }
    router.push(nextUnreadHref ?? '/')
    router.refresh()
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!isShortcutEvent(e)) return
      const go = (href: string | null) => {
        if (!href) return
        e.preventDefault()
        if (confirmLeaveWithUnsavedNote()) router.push(href)
      }
      switch (e.key) {
        case 'j':
          go(nextHref)
          break
        case 'k':
          go(previousHref)
          break
        case 'u':
          go(listHref)
          break
        case 'm':
          e.preventDefault()
          void toggle()
          break
        case 'n':
          e.preventDefault()
          void markReadAndNext()
          break
        case 'v':
          e.preventDefault()
          window.open(originalUrl, '_blank', 'noopener,noreferrer')
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const navClass = 'btn focus-ring'
  const guard = (e: React.MouseEvent) => {
    if (!confirmLeaveWithUnsavedNote()) e.preventDefault()
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-2">
      <Link href={listHref} onClick={guard} title="Back to list (u)" aria-keyshortcuts="u" className={navClass}>
        Back
      </Link>
      <span className="inline-flex">
        {previousHref ? (
          <Link href={previousHref} onClick={guard} title="Previous (k)" aria-keyshortcuts="k" className={navClass}>
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={`${navClass} opacity-50`}>
            Previous
          </span>
        )}
        {nextHref ? (
          <Link href={nextHref} onClick={guard} title="Next (j)" aria-keyshortcuts="j" className={`${navClass} -ml-px`}>
            Next
          </Link>
        ) : (
          <span aria-disabled="true" className={`${navClass} -ml-px opacity-50`}>
            Next
          </span>
        )}
      </span>
      <ReadCheckbox read={read} onToggle={toggle} message={message} />
      <button
        type="button"
        onClick={() => void markReadAndNext()}
        disabled={advancing}
        title="Mark read and open the next unread (n)"
        aria-keyshortcuts="n"
        className="btn btn-primary focus-ring"
      >
        {nextUnreadHref ? 'Mark read and next' : 'Mark read and finish'}
      </button>
      <a href={originalUrl} target="_blank" rel="noopener noreferrer" title="View original (v)" aria-keyshortcuts="v" className={navClass}>
        View original
      </a>
      <span role="status" className="text-danger">
        {advanceMessage}
      </span>
    </div>
  )
}
