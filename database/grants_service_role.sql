-- SaHARA MVP 2.0 — Narrowly Scoped Backend Privileges for Existing Supabase Databases
-- Non-destructive: preserves all existing tables, records, and Row Level Security.
-- Use this when "Disable automatic API grants for new tables" was enabled during
-- Supabase project creation and backend requests fail with PostgreSQL 42501
-- ("permission denied for table ..." or "permission denied for schema public").

-- 1. Confirm Row Level Security remains enabled on all 5 core tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employer_demands ENABLE ROW LEVEL SECURITY;

-- 2. Revoke direct table access from public client roles (defense-in-depth)
REVOKE ALL ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
FROM anon, authenticated;

-- 3. Grant narrowly scoped schema + table privileges exclusively to backend service_role
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
TO service_role;

-- 4. Grant execute on the atomic graduate registration function (if installed)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'register_graduate_atomic'
  ) THEN
    REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) TO service_role;
  END IF;
END $$;
