import { LoginForm } from '@/components/LoginForm'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Sign in — Readdo',
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-chrome px-3">
      <div className="w-full max-w-sm space-y-4 border border-rule bg-paper p-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight">
            read<span className="text-link">do</span>
          </h1>
          <p className="text-muted">A reader that does what you want.</p>
        </div>
        <LoginForm />
      </div>
    </div>
  )
}
