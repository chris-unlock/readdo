'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { saveSortChoice, type SortOrder } from '@/lib/sort'

const OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
]

/** Newest first / Oldest first (REQ-Q-3). The choice is kept in a device cookie. */
export function SortToggle({ order }: { order: SortOrder }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function choose(value: SortOrder) {
    if (value === order) return
    saveSortChoice(value)
    startTransition(() => router.refresh())
  }

  return (
    <div
      role="group"
      aria-label="Sort order"
      className="inline-flex"
    >
      {OPTIONS.map((option) => {
        const pressed = option.value === order
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            disabled={isPending}
            onClick={() => choose(option.value)}
            className="btn focus-ring -ml-px first:ml-0"
          >
            {option.label}
            <span className="sr-only"> first</span>
          </button>
        )
      })}
    </div>
  )
}
