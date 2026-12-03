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
      className="inline-flex rounded-full border border-zinc-200 dark:border-zinc-700 p-0.5"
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
            className={`min-h-10 px-3 text-sm rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-50 disabled:opacity-60 ${
              pressed
                ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50'
            }`}
          >
            {option.label}
            <span className="sr-only"> first</span>
          </button>
        )
      })}
    </div>
  )
}
