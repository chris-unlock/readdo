'use client'

import { useEffect, useRef } from 'react'
import { isTypingTarget } from '@/lib/keys'

const KEYS: [string, string][] = [
  ['j / k', 'Next / previous item'],
  ['o or Enter', 'Open item'],
  ['m', 'Mark read / unread'],
  ['n', 'Mark read and open next unread'],
  ['v', 'View original'],
  ['u', 'Back to list'],
  ['r', 'Refresh'],
  ['?', 'Show shortcuts'],
]

/** "?" opens a list of keyboard shortcuts. Native dialog: focus moves in and back. */
export function ShortcutHelp() {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
      e.preventDefault()
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="focus-ring inline-flex min-h-10 items-center rounded-[2px] hover:text-ink hover:underline"
      >
        Keyboard shortcuts <span aria-hidden="true">(?)</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="shortcut-help-title"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] border border-rule bg-paper p-4 text-ink backdrop:bg-black/30"
      >
        <h2 id="shortcut-help-title" className="mb-3 text-base font-bold">
          Keyboard shortcuts
        </h2>
        <table className="w-full">
          <tbody>
            {KEYS.map(([key, what]) => (
              <tr key={key} className="border-t border-rule">
                <th scope="row" className="py-1.5 pr-4 text-left font-mono font-normal whitespace-nowrap">
                  {key}
                </th>
                <td className="py-1.5">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <form method="dialog" className="mt-4 text-right">
          <button className="btn focus-ring">Close</button>
        </form>
      </dialog>
    </>
  )
}
