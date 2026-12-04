'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isShortcutEvent } from '@/lib/keys'
import { sendReadToggle, toggleFailedMessage } from '@/lib/read-toggle'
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
  const { read, toggle, message } = useReadState(entryId, isRead)
  const [advanceMessage, setAdvanceMessage] = useState('')
  const [advancing, setAdvancing] = useState(false)

  async function markReadAndNext() {
    if (advancing) return
    setAdvancing(true)
    setAdvanceMessage('')
    if (!read) {
      const result = await sendReadToggle(entryId, false)
      if (!result.ok) {
        setAdvanceMessage(toggleFailedMessage(true))
        setAdvancing(false)
        return
      }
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
        router.push(href)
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

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-2">
      <Link href={listHref} className={navClass}>
        Back
      </Link>
      <span className="inline-flex">
        {previousHref ? (
          <Link href={previousHref} className={navClass}>
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={`${navClass} opacity-50`}>
            Previous
          </span>
        )}
        {nextHref ? (
          <Link href={nextHref} className={`${navClass} -ml-px`}>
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
        className="btn btn-primary focus-ring"
      >
        {nextUnreadHref ? 'Mark read and next' : 'Mark read and finish'}
      </button>
      <a href={originalUrl} target="_blank" rel="noopener noreferrer" className={navClass}>
        View original
      </a>
      <span role="status" className="text-danger">
        {advanceMessage}
      </span>
    </div>
  )
}
