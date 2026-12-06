'use client'
import { useFormStatus } from 'react-dom'

// Disabled while the sign-in request runs, so a double tap cannot spend the
// one-time link twice and land on an error.
export function ConfirmButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-primary focus-ring w-full border-link bg-[color-mix(in_srgb,var(--link)_10%,var(--paper))] text-link hover:bg-[color-mix(in_srgb,var(--link)_18%,var(--paper))]"
    >
      {pending ? 'Signing in…' : 'Sign in'}
    </button>
  )
}
