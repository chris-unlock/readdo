import { LoginForm } from '@/components/LoginForm'
import { PublicHeader } from '@/components/PublicHeader'
import { loginErrorMessage } from '@/lib/auth-confirm'

// Title, description and sharing tags come from the root layout: this is the
// page a first-time visitor lands on.

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const initialError = loginErrorMessage((await searchParams).error)

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <PublicHeader link={{ href: '/about', label: 'About' }} />
      <main className="mx-auto w-full max-w-2xl px-3 py-8 sm:px-6 sm:py-16 lg:py-24">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">The reader, resurrected.</p>
        <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight">
          <span className="block">Read what you want.</span>{' '}
          <span className="block">Then be done.</span>
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed">
          An old-school RSS reader for a better relationship with the internet. Follow your favorite
          sources, read what&rsquo;s new, and get on with your day.
        </p>
        <div className="mt-6 max-w-sm">
          <LoginForm initialError={initialError} />
        </div>
        <p className="mt-8 border-t border-rule pt-4 text-muted">
          No algorithm. No endless feed. Your interests. Your limits.
        </p>
      </main>
    </div>
  )
}
