import Link from 'next/link'

export function EmptyLibrary() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
      <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Your library is empty
      </p>
      <p className="text-sm text-zinc-400 dark:text-zinc-500">
        Add a feed to start reading.
      </p>
      <Link
        href="/subscriptions"
        className="mt-2 inline-flex items-center rounded-md bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 transition-colors"
      >
        Add your first feed →
      </Link>
    </div>
  )
}
