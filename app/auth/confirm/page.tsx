import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { ConfirmButton } from '@/components/ConfirmButton'
import { parseConfirmParams } from '@/lib/auth-confirm'
import { confirmSignIn } from './actions'

export const metadata = { title: 'Sign in — Readdo' }

// The sign-in email links here. Loading this page does not use the token, so a
// mail app or scanner opening the link first cannot spend it.
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { token_hash, type } = await searchParams
  const params = parseConfirmParams(token_hash, type)

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <PublicHeader link={{ href: '/about', label: 'About' }} />
      <main className="mx-auto w-full max-w-2xl px-3 py-8 sm:px-6 sm:py-16 lg:py-24">
        <h1 className="text-2xl font-bold leading-tight tracking-tight">Sign in to Readdo</h1>
        {params ? (
          <>
            <p className="mt-3">Press Sign in to finish.</p>
            <form action={confirmSignIn} className="mt-6 max-w-sm">
              <input type="hidden" name="token_hash" value={params.tokenHash} />
              <input type="hidden" name="type" value="email" />
              <ConfirmButton />
            </form>
          </>
        ) : (
          <p className="mt-3">
            This link is incomplete. Copy the full address from the email, or go to the{' '}
            <Link href="/login" className="focus-ring text-link underline">
              sign-in page
            </Link>{' '}
            to send a new one.
          </p>
        )}
      </main>
    </div>
  )
}
