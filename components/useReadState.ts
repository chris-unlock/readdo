'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { sendReadToggle, toggleFailedMessage } from '@/lib/read-toggle'

/**
 * Optimistic read state for one entry (REQ-OPT-1). The control flips at once;
 * a failed request flips it back and sets a message for a status region.
 * Requests never overlap: a new action waits for the one in flight.
 * Local state is kept only while the server still reports the value it was
 * based on; once the server value changes (refresh, mark all read), it wins.
 */
export function useReadState(entryId: string, serverRead: boolean) {
  const router = useRouter()
  const [local, setLocal] = useState<{ value: boolean; base: boolean } | null>(null)
  const [message, setMessage] = useState('')
  const inFlight = useRef<Promise<boolean> | null>(null)
  const current = useRef(serverRead)

  const read = local && local.base === serverRead ? local.value : serverRead
  useLayoutEffect(() => {
    current.current = read
  })

  /** Set the read state to `wanted`. Resolves true when the server has it. */
  const setRead = useCallback(
    async (wanted: boolean): Promise<boolean> => {
      while (inFlight.current) await inFlight.current
      if (current.current === wanted) return true
      const run = (async () => {
        const was = current.current
        setLocal({ value: wanted, base: serverRead })
        setMessage('')
        const result = await sendReadToggle(entryId, was)
        setLocal({ value: result.read, base: serverRead })
        current.current = result.read
        if (!result.ok) setMessage(toggleFailedMessage(wanted))
        return result.ok
      })()
      inFlight.current = run
      const ok = await run
      inFlight.current = null
      if (ok) router.refresh()
      return ok
    },
    [entryId, serverRead, router]
  )

  const toggle = useCallback(() => setRead(!current.current), [setRead])
  const markRead = useCallback(() => setRead(true), [setRead])

  return { read, toggle, markRead, message }
}
