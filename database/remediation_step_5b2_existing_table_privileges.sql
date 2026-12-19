-- =============================================================================
-- SaHARA — Step 5B.2 OPTIONAL SEPARATE REMEDIATION: Existing Table Privileges
-- =============================================================================
-- STATUS: OPTIONAL PROPOSAL — DO NOT EXECUTE WITHOUT EXPLICIT OWNER APPROVAL
--
-- Background (Section 17):
--   Earlier live database audits identified unnecessary effective privileges
--   (TRUNCATE, REFERENCES, TRIGGER, and PG 17 MAINTAIN — as well as legacy
--   default grants on anon/authenticated) on the 5 existing application tables:
--     public.users
--     public.companies
--     public.graduate_profiles
--     public.referrals
--     public.employer_demands
--
-- Scope & safety guarantees:
--   - Kept strictly SEPARATE from `database/migration_5b2_profile_foundation.sql`
--     so existing table permissions are never altered as an undocumented side effect.
--   - Run ONLY after `database/preflight_step_5b2.sql` (Section 6, 7, 8, 10)
--     confirms that unnecessary effective privileges still exist on the 5 tables.
--   - Revokes ALL table privileges from PUBLIC, anon, authenticated, and
--     service_role on the 5 existing application tables, then explicitly re-grants
--     ONLY SELECT, INSERT, UPDATE, DELETE to `service_role` (and USAGE on schema
--     public to `service_role`).
--   - Keeps Row Level Security enabled on all 5 tables.
--   - Does NOT modify Supabase-managed role memberships (pg_auth_members).
--   - Does NOT alter project-wide ALTER DEFAULT PRIVILEGES.
--   - Verifies backend service_role CRUD and absence of excess privileges inside
--     the same transaction before committing (rolls back cleanly if any check fails).
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public;

-- 1. Confirm all 5 baseline tables exist before modifying grants
DO $$
DECLARE
  v_missing TEXT[];
BEGIN
  SELECT ARRAY(
    SELECT req_tbl
    FROM unnest(ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']) AS req_tbl
    WHERE NOT EXISTS (
      SELECT 1 FROM information_schema.tables t
      WHERE t.table_schema = 'public' AND t.table_name = req_tbl
    )
  ) INTO v_missing;

  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Privilege remediation aborted: missing baseline tables: %', array_to_string(v_missing, ', ');
  END IF;
END $$;

-- 2. Confirm RLS remains enabled on all 5 core tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employer_demands ENABLE ROW LEVEL SECURITY;

-- 3. Revoke all direct privileges (including TRUNCATE, REFERENCES, TRIGGER, and PG 17 MAINTAIN)
REVOKE ALL ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
FROM PUBLIC, anon, authenticated, service_role;

-- 4. Grant narrowly scoped backend CRUD exclusively to service_role
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
TO service_role;

-- 5. In-transaction verification assertions
DO $$
DECLARE
  v_tbl TEXT;
  v_is_pg17 BOOLEAN := (current_setting('server_version_num')::INTEGER >= 170000);
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']
  LOOP
    -- Required backend CRUD for service_role
    IF NOT (
      has_table_privilege('service_role', format('public.%I', v_tbl), 'SELECT')
      AND has_table_privilege('service_role', format('public.%I', v_tbl), 'INSERT')
      AND has_table_privilege('service_role', format('public.%I', v_tbl), 'UPDATE')
      AND has_table_privilege('service_role', format('public.%I', v_tbl), 'DELETE')
    ) THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: service_role missing required CRUD on public.%', v_tbl;
    END IF;

    -- Zero access for anon and authenticated
    IF has_table_privilege('anon', format('public.%I', v_tbl), 'SELECT')
       OR has_table_privilege('anon', format('public.%I', v_tbl), 'INSERT')
       OR has_table_privilege('authenticated', format('public.%I', v_tbl), 'SELECT')
       OR has_table_privilege('authenticated', format('public.%I', v_tbl), 'INSERT')
    THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: anon or authenticated retains access on public.%', v_tbl;
    END IF;

    -- No excess DDL/maintenance privileges for service_role
    IF has_table_privilege('service_role', format('public.%I', v_tbl), 'TRUNCATE')
       OR has_table_privilege('service_role', format('public.%I', v_tbl), 'REFERENCES')
       OR has_table_privilege('service_role', format('public.%I', v_tbl), 'TRIGGER')
    THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: service_role retains excess privilege on public.%', v_tbl;
    END IF;

    IF v_is_pg17 AND has_table_privilege('service_role', format('public.%I', v_tbl), 'MAINTAIN') THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: service_role retains MAINTAIN on public.%', v_tbl;
    END IF;
  END LOOP;
END $$;

COMMIT;
