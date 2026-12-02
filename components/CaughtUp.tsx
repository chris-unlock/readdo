import Link from 'next/link'

export function CaughtUp() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
      <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        You&rsquo;re all caught up.
      </p>
      <p className="text-sm text-zinc-400 dark:text-zinc-500">
        New posts will appear when your sources publish.
      </p>
      <Link
        href="/subscriptions"
        className="text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 mt-2"
      >
        Browse subscriptions →
      </Link>
    </div>
  )
}
