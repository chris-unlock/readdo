'use server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginErrorFor, parseConfirmParams } from '@/lib/auth-confirm'

// Runs only when the reader presses "Sign in" (a POST). Opening the link,
// whether by a person, a mail app preview or a link scanner, uses up nothing.
export async function confirmSignIn(formData: FormData) {
  const params = parseConfirmParams(formData.get('token_hash'), formData.get('type'))
  if (!params) redirect('/login?error=link')

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ type: 'email', token_hash: params.tokenHash })

  if (error) {
    // Never log the token or the address.
    console.error('Sign-in link failed', { code: error.code, status: error.status })
    redirect(`/login?error=${loginErrorFor(error.code)}`)
  }

  redirect('/')
}
