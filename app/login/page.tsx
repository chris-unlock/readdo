import { LoginForm } from '@/components/LoginForm'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Sign in — Readdo',
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Readdo
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            A reader that does what you want.
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  )
}
