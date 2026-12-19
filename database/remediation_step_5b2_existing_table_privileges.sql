-- =============================================================================
-- SaHARA — Step 5B.3b.1 OPTIONAL SEPARATE REMEDIATION: Existing Table Privileges
-- =============================================================================
-- STATUS: OPTIONAL PROPOSAL — DO NOT EXECUTE WITHOUT EXPLICIT OWNER APPROVAL
--
-- Background (Section 16, DB5-006, DB5-009 & Verified PG 17.12 Live Preflight):
--   The completed read-only live Supabase preflight (PostgreSQL 17.12) confirmed
--   60 unnecessary table grants (including TRUNCATE, REFERENCES, TRIGGER, PG 17
--   MAINTAIN, and legacy anon/authenticated/PUBLIC grants) across the 5 existing
--   application tables:
--     1. public.users
--     2. public.companies
--     3. public.graduate_profiles
--     4. public.referrals
--     5. public.employer_demands
--
-- Why targeted revocations are preferred over broad REVOKE ALL + RE-GRANT:
--   - `service_role` CRUD (`SELECT, INSERT, UPDATE, DELETE`) is NEVER stripped
--     even transiently inside the transaction; only unnecessary privileges
--     (`TRUNCATE`, `REFERENCES`, `TRIGGER`, PG 17+ `MAINTAIN`, and `GRANT OPTION`)
--     are targeted for removal from `service_role`.
--   - `PUBLIC`, `anon`, and `authenticated` have ALL table and column grants
--     revoked because SaHARA uses a custom server-side Express backend + JWT
--     session architecture and NEVER queries PostgreSQL directly from browsers.
--   - Legitimate table ownership and Supabase-managed administrative privileges
--     (`postgres`, `supabase_admin`) are completely preserved.
--   - Supabase-managed role memberships (`pg_auth_members`) and project-wide
--     `ALTER DEFAULT PRIVILEGES` are NEVER modified.
--   - Existing Row Level Security (RLS) remains enabled with zero permissive
--     public policies.
--   - If any unexpected inherited privilege keeps `PUBLIC`, `anon`, or
--     `authenticated` able to access a table after object-level revocations,
--     the post-change assertion ABORTS and rolls back cleanly so the blocker
--     can be investigated without modifying global role configuration.
--
-- Expected Impact on Active SaHARA Workflows (ZERO disruption expected):
--   All active backend queries (`src/server/db.ts`) authenticate exclusively
--   with `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` (`service_role`)
--   and perform only SELECT, INSERT, UPDATE, and DELETE operations:
--     1. Registration               -> INSERT users + graduate_profiles (or RPC) -> Preserved
--     2. Sign-in                    -> SELECT users by email                     -> Preserved
--     3. Graduate profile view/edit -> SELECT / UPDATE graduate_profiles         -> Preserved
--     4. CEDeC directory            -> SELECT graduate_profiles                  -> Preserved
--     5. Employer verification      -> SELECT / UPDATE companies                 -> Preserved
--     6. Referral management        -> SELECT / INSERT / UPDATE referrals        -> Preserved
--     7. Hiring demands             -> SELECT / INSERT / UPDATE employer_demands -> Preserved
--     8. CSV exports                -> SELECT graduate_profiles                  -> Preserved
--     9. Analytics                  -> SELECT aggregate rows across core tables  -> Preserved
--   None of these 9 workflows require TRUNCATE, REFERENCES, TRIGGER, MAINTAIN,
--   GRANT OPTION, or direct `anon`/`authenticated`/`PUBLIC` table access.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public;

-- -----------------------------------------------------------------------------
-- SECTION 1: PRECONDITIONS (Verify all 5 baseline tables & roles exist)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_missing_tables TEXT[];
  v_missing_roles TEXT[];
  v_tbl TEXT;
  v_tbl_oid OID;
  v_role TEXT;
  v_priv TEXT;
  v_excess_count INTEGER := 0;
  v_table_has_excess BOOLEAN;
  v_is_pg17 BOOLEAN := (current_setting('server_version_num')::INTEGER >= 170000);
  v_all_privs TEXT[];
BEGIN
  v_all_privs := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  IF v_is_pg17 THEN
    v_all_privs := array_append(v_all_privs, 'MAINTAIN');
  END IF;

  SELECT ARRAY(
    SELECT req_tbl
    FROM unnest(ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']) AS req_tbl
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = req_tbl AND c.relkind = 'r'
    )
  ) INTO v_missing_tables;

  IF array_length(v_missing_tables, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Privilege remediation aborted: missing baseline table(s): %',
      array_to_string(v_missing_tables, ', ');
  END IF;

  SELECT ARRAY(
    SELECT req_role
    FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS req_role
    WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = req_role)
  ) INTO v_missing_roles;

  IF array_length(v_missing_roles, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Privilege remediation aborted: expected Supabase role(s) missing: %',
      array_to_string(v_missing_roles, ', ');
  END IF;

  -- Confirm preflight findings: inspect PUBLIC via ACL metadata (grantee OID 0,
  -- DB5-009) and actual roles via has_table_privilege() across all privileges.
  FOREACH v_tbl IN ARRAY ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']
  LOOP
    v_tbl_oid := format('public.%I', v_tbl)::regclass;
    v_table_has_excess := EXISTS (
      SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS acl
      WHERE c.oid = v_tbl_oid
        AND acl.grantee = 0
    )
    OR has_table_privilege('service_role', v_tbl_oid, 'TRUNCATE')
    OR has_table_privilege('service_role', v_tbl_oid, 'REFERENCES')
    OR has_table_privilege('service_role', v_tbl_oid, 'TRIGGER')
    OR (v_is_pg17 AND has_table_privilege('service_role', v_tbl_oid, 'MAINTAIN'))
    OR has_table_privilege('service_role', v_tbl_oid, 'SELECT WITH GRANT OPTION')
    OR has_table_privilege('service_role', v_tbl_oid, 'INSERT WITH GRANT OPTION')
    OR has_table_privilege('service_role', v_tbl_oid, 'UPDATE WITH GRANT OPTION')
    OR has_table_privilege('service_role', v_tbl_oid, 'DELETE WITH GRANT OPTION')
    OR EXISTS (
      SELECT 1
      FROM pg_attribute a
      CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
      WHERE a.attrelid = v_tbl_oid
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND a.attacl IS NOT NULL
        AND (acl.grantee = 0 OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role'))
    );

    IF NOT v_table_has_excess THEN
      FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated']
      LOOP
        FOREACH v_priv IN ARRAY v_all_privs
        LOOP
          IF has_table_privilege(v_role, v_tbl_oid, v_priv)
             OR has_table_privilege(v_role, v_tbl_oid, v_priv || ' WITH GRANT OPTION')
          THEN
            v_table_has_excess := TRUE;
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    IF v_table_has_excess THEN
      v_excess_count := v_excess_count + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Existing-table privilege remediation proceeding: % of 5 core tables currently exhibit excess application-role or PUBLIC privileges.', v_excess_count;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 2: PRESERVE ROW LEVEL SECURITY ON ALL 5 CORE TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employer_demands ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- SECTION 3: TARGETED PRIVILEGE REVOCATIONS & REQUIRED CRUD ASSURANCE
-- -----------------------------------------------------------------------------
-- 3a. Revoke all direct table (and column) grants from PUBLIC, anon, authenticated
REVOKE ALL ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
FROM PUBLIC, anon, authenticated;

-- 3b. Targeted revocation of unnecessary DDL/maintenance privileges from service_role
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
FROM service_role;

-- 3c. Remove any WITH GRANT OPTION from service_role on CRUD privileges
REVOKE GRANT OPTION FOR SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
FROM service_role;

-- 3d. Conditionally revoke PostgreSQL 17+ MAINTAIN privilege without breaking PG 15/16
DO $$
BEGIN
  IF current_setting('server_version_num')::INTEGER >= 170000 THEN
    EXECUTE '
      REVOKE MAINTAIN ON TABLE
        public.users,
        public.companies,
        public.graduate_profiles,
        public.referrals,
        public.employer_demands
      FROM PUBLIC, anon, authenticated, service_role
    ';
  END IF;
END $$;

-- 3e. Explicitly revoke any residual column-level grants on the 5 tables
DO $$
DECLARE
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT DISTINCT
      c.relname AS table_name,
      a.attname AS column_name,
      CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(acl.grantee)) END AS grantee_sql
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid
    CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
    WHERE n.nspname = 'public'
      AND c.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND a.attacl IS NOT NULL
      AND (acl.grantee = 0 OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role'))
  LOOP
    EXECUTE format(
      'REVOKE ALL (%I) ON TABLE public.%I FROM %s',
      v_rec.column_name,
      v_rec.table_name,
      v_rec.grantee_sql
    );
  END LOOP;
END $$;

-- 3f. Ensure strictly minimal backend CRUD (without GRANT OPTION) for service_role
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands
TO service_role;

-- -----------------------------------------------------------------------------
-- SECTION 4: COMPREHENSIVE IN-TRANSACTION VERIFICATION ASSERTIONS (DB5-006 / DB5-009)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
  v_tbl_oid OID;
  v_role TEXT;
  v_priv TEXT;
  v_is_pg17 BOOLEAN := (current_setting('server_version_num')::INTEGER >= 170000);
  v_all_privs TEXT[];
  v_rls BOOLEAN;
  v_policy_count INTEGER;
  v_public_acl_count INTEGER;
  v_col_grant_count INTEGER;
BEGIN
  v_all_privs := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  IF v_is_pg17 THEN
    v_all_privs := array_append(v_all_privs, 'MAINTAIN');
  END IF;

  FOREACH v_tbl IN ARRAY ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']
  LOOP
    v_tbl_oid := format('public.%I', v_tbl)::regclass;

    -- Confirm RLS remains enabled with 0 permissive public policies
    SELECT c.relrowsecurity INTO v_rls FROM pg_class c WHERE c.oid = v_tbl_oid;
    SELECT COUNT(*) INTO v_policy_count FROM pg_policies WHERE schemaname = 'public' AND tablename = v_tbl;

    IF v_rls IS DISTINCT FROM TRUE OR v_policy_count <> 0 THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: unexpected RLS state on public.% (rls=%, policies=%).',
        v_tbl, v_rls, v_policy_count;
    END IF;

    -- Confirm service_role has exact CRUD without GRANT OPTION
    FOREACH v_priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']
    LOOP
      IF NOT has_table_privilege('service_role', v_tbl_oid, v_priv) THEN
        RAISE EXCEPTION 'Privilege remediation assertion failed: service_role missing required "%" on public.%.',
          v_priv, v_tbl;
      END IF;
      IF has_table_privilege('service_role', v_tbl_oid, v_priv || ' WITH GRANT OPTION') THEN
        RAISE EXCEPTION 'Privilege remediation assertion failed: service_role retains "% WITH GRANT OPTION" on public.%.',
          v_priv, v_tbl;
      END IF;
    END LOOP;

    -- Confirm service_role has ZERO excess DDL/maintenance privileges
    FOREACH v_priv IN ARRAY ARRAY['TRUNCATE', 'REFERENCES', 'TRIGGER']
    LOOP
      IF has_table_privilege('service_role', v_tbl_oid, v_priv) THEN
        RAISE EXCEPTION 'Privilege remediation assertion failed: service_role retains excess "%" on public.%.',
          v_priv, v_tbl;
      END IF;
    END LOOP;

    IF v_is_pg17 AND has_table_privilege('service_role', v_tbl_oid, 'MAINTAIN') THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: service_role retains PG 17 "MAINTAIN" on public.%.',
        v_tbl;
    END IF;

    -- Confirm PUBLIC (pseudo-grantee OID 0, DB5-009) has ZERO table ACL entries
    SELECT COUNT(*) INTO v_public_acl_count
    FROM pg_class c
    CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS acl
    WHERE c.oid = v_tbl_oid
      AND acl.grantee = 0;

    IF v_public_acl_count <> 0 THEN
      RAISE EXCEPTION 'Privilege remediation blocked: PUBLIC (grantee OID 0) retains % effective table privilege entry/entries on public.% after object-level REVOKE.',
        v_public_acl_count, v_tbl;
    END IF;

    -- Confirm actual roles anon and authenticated have ZERO effective privileges or GRANT OPTION across ALL types
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      FOREACH v_priv IN ARRAY v_all_privs
      LOOP
        IF has_table_privilege(v_role, v_tbl_oid, v_priv) THEN
          RAISE EXCEPTION 'Privilege remediation blocked: role "%" retains effective "%" privilege on public.% after object-level REVOKE (check inherited role memberships — do NOT alter global roles without review).',
            v_role, v_priv, v_tbl;
        END IF;
        IF has_table_privilege(v_role, v_tbl_oid, v_priv || ' WITH GRANT OPTION') THEN
          RAISE EXCEPTION 'Privilege remediation blocked: role "%" retains "% WITH GRANT OPTION" on public.% after object-level REVOKE.',
            v_role, v_priv, v_tbl;
        END IF;
      END LOOP;
    END LOOP;

    -- Confirm ZERO residual explicit column-level grants
    SELECT COUNT(*) INTO v_col_grant_count
    FROM pg_attribute a
    CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
    WHERE a.attrelid = v_tbl_oid
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND a.attacl IS NOT NULL
      AND (acl.grantee = 0 OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role'));

    IF v_col_grant_count <> 0 THEN
      RAISE EXCEPTION 'Privilege remediation assertion failed: % residual column-level grant(s) remain on public.%.',
        v_col_grant_count, v_tbl;
    END IF;
  END LOOP;
END $$;

COMMIT;
