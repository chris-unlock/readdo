import Link from 'next/link'
import { SignOutButton } from './SignOutButton'

export function NavBar({ userEmail }: { userEmail: string }) {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
      <div className="max-w-3xl mx-auto px-4 h-12 flex items-center justify-between">
        <nav className="flex items-center gap-6 text-sm">
          <Link
            href="/"
            className="inline-flex items-center min-h-10 rounded-sm font-semibold text-zinc-900 dark:text-zinc-50 hover:text-zinc-600 dark:hover:text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            Readdo
          </Link>
          <Link
            href="/read"
            className="inline-flex items-center min-h-10 rounded-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            Read
          </Link>
          <Link
            href="/subscriptions"
            className="inline-flex items-center min-h-10 rounded-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            Subscriptions
          </Link>
        </nav>
        <div className="flex items-center gap-3 text-sm text-zinc-500 dark:text-zinc-400">
          <span className="hidden sm:block truncate max-w-[200px]">{userEmail}</span>
          <SignOutButton />
        </div>
      </div>
    </header>
  )
}
