'use client'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

export function MarkReadButton({
  entryId,
  isRead,
}: {
  entryId: string
  isRead: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  async function toggle() {
    const method = isRead ? 'DELETE' : 'POST'
    await fetch(`/api/entries/${entryId}/read`, { method })
    startTransition(() => router.refresh())
  }

  return (
    <button
      onClick={toggle}
      disabled={isPending}
      title={isRead ? 'Mark unread' : 'Mark read'}
      className={`text-xs px-2.5 py-1 rounded-full border transition-colors disabled:opacity-50 ${
        isRead
          ? 'border-zinc-200 dark:border-zinc-700 text-zinc-400 dark:text-zinc-500 hover:border-zinc-400'
          : 'border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900 hover:text-white dark:hover:bg-zinc-50 dark:hover:text-zinc-900'
      }`}
    >
      {isRead ? 'Read' : 'Mark read'}
    </button>
  )
}
