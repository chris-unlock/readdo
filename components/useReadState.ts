'use client'

import { useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { sendReadToggle, toggleFailedMessage } from '@/lib/read-toggle'

/**
 * Optimistic read state for one entry (REQ-OPT-1). The control flips at once;
 * a failed request flips it back and sets a message for a status region.
 * Clicks while a request is in flight are ignored, so requests never conflict.
 * After the reader has toggled locally, local state wins over server props.
 */
export function useReadState(entryId: string, serverRead: boolean) {
  const router = useRouter()
  const [local, setLocal] = useState<boolean | null>(null)
  const [message, setMessage] = useState('')
  const busy = useRef(false)
  const read = local ?? serverRead

  const toggle = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    const wanted = !read
    setLocal(wanted)
    setMessage('')
    const result = await sendReadToggle(entryId, read)
    setLocal(result.read)
    if (!result.ok) setMessage(toggleFailedMessage(wanted))
    busy.current = false
    if (result.ok) router.refresh()
  }, [entryId, read, router])

  return { read, toggle, message, touched: local !== null }
}
