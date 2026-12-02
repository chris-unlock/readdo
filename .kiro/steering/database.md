---
inclusion: always
---

# Database changes: Docker and the Supabase CLI

Schema changes are migration files in `supabase/migrations/`, applied with the Supabase CLI. Do not paste SQL into the Supabase dashboard, and do not edit a migration after it has been applied to the hosted project. Add a new numbered file instead.

## Local first

- The local stack runs in Docker from `supabase/config.toml` (project id `readdo`). Start it with `npm run db:start`. Other Supabase containers on this machine belong to other projects; leave them alone.
- Apply pending migrations with `npm run db:migrate` (`supabase migration up --local`). It keeps local data.
- Regenerate `lib/supabase/types.ts` with `npm run db:types` after every schema change. Never hand-edit that file. Keep stderr out of it (the script redirects stdout only).
- `supabase db reset` wipes local data. Ask before running it.
- Database-level tests run against the local stack only and refuse to run against any other host.

## Every new table

- Enable row-level security and write policies for each command the app uses. Ownership is `user_id = auth.uid()`.
- Add explicit grants in the same migration. New Supabase projects do not auto-grant table access: give `authenticated` only the row privileges the app needs, `service_role` full access, and `anon` nothing unless the app reads that table without a session.
- Foreign keys that cascade delete user content (such as notes) need a deliberate decision about what the user sees before data is removed.

## Production

- Production changes only through `supabase db push`, after `supabase db push --dry-run` has been read and the owner has said to go ahead. The owner runs `supabase login` and `supabase link`; do not read or write `.env.local` or any credential file.
- `npm run build` runs `scripts/check-migrations.mjs` first. On Vercel production builds it fails if the cloud database is behind the migrations in the repo, so the order is always: `supabase db push`, then deploy the code. Preview builds only warn. Never add a migration file without also pushing it before the deploy that depends on it.
- Migration 0001 was applied by hand before the CLI workflow existed. `supabase migration repair --status applied 0001` is needed once after linking, before the first `db push`.
