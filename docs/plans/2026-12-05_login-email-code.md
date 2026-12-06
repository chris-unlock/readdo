# Sign-in email: code, raw link, confirm page (branch `login-email-code`)

Status: open

## Goal

Sign-in links sometimes fail on iPhones. Likely cause: the Mail app or a link scanner opens the one-time link before the reader taps it. Make sign-in work even when that happens.

## Decisions

- The email has three ways in: a button, the same link as plain text, and the 6-digit code.
- The link goes to `/auth/confirm?token_hash=…&type=email`. That page only shows a "Sign in" button. The token is checked when the button is pressed (a POST server action), so a prefetch or scan uses up nothing. The token hash is checked on the server, so the link does not need the browser that asked for it.
- Copy pass (owner request): the email is two labelled options, "Open the link" (then press Sign in) and "Or type the code" (on the page where you entered your email), with a note that both work once, for 1 hour, and using one uses up the other. The form says what was sent and offers "Change address or send again". The "Send sign-in link" button keeps its name because the Devpost judging steps quote it.
- After sending, the sign-in form asks for the code (`verifyOtp({ email, token, type: 'email' })`).
- `/auth/callback` stays for links already in inboxes.
- Failures are logged with Supabase's error code (never the token or email), and `/login?error=…` shows a short message.
- Links use `{{ .RedirectTo }}`, and the form sends its bare origin, so a preview's email links to that preview (owner, 2026-12-05: test on previews going forward). Hosted Redirect URLs needs `https://readdo-*-chris-unlock-projects.vercel.app`; any other origin falls back to the Site URL. Previews still share the production database; a staging environment with its own Supabase project is separate later work.
- One template file serves both "magic link" (returning users) and "confirm signup" (first sign-in).
- Hosted templates are set by pasting into the dashboard (Authentication > Email Templates). Not `supabase config push`: `config.toml` holds local values such as `site_url = http://localhost:3000`.

## Verification

- [x] Unit tests for the confirm action (only `type=email`, missing/oversized token, error redirect, no token in logs). `tests/auth-confirm.test.ts`.
- [x] Local stack (Playwright + Mailpit): a scanner-style GET of the link leaves it usable; link + Sign in signs in; the spent link in a fresh browser lands on `/login?error=expired` with the message; incomplete link explains itself; wrong code shows the error; right code signs in; "Change address or send again" keeps the address.
- [x] tsc, lint, tests (281 passed, 33 skipped), production build.
- [x] Local production build: emails requested from localhost and 127.0.0.1 each link back to that origin and sign in.
- [x] Owner pasted the templates on hosted (RedirectTo version).
- [ ] Preview: add the redirect wildcard, request from the preview on iPhone, sign in by link and by code.

## Remaining

- Owner: paste supabase/templates/magic_link.html into hosted Email Templates for Magic link and Confirm signup, with subject "Your Readdo sign-in link and code". Check Site URL and that the email OTP expiry is 1 hour (the email says so). Then iPhone test, review, merge.

