-- Reports the newest applied migration so a deploy can check that the database
-- is up to date before new code goes live (see scripts/check-migrations.mjs).
--
-- Exposes one short version string such as '0004'. It reveals nothing about
-- data, so the anon role may call it: the check runs during the Vercel build
-- with the publishable key and no user session.

CREATE OR REPLACE FUNCTION public.schema_version()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT max(version) FROM supabase_migrations.schema_migrations
$$;

REVOKE ALL ON FUNCTION public.schema_version() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.schema_version() TO anon, authenticated, service_role;
