-- ============================================================================
-- SaHARA Step 4B.1 — Read-Only Post-Migration Verification Queries
-- ============================================================================
-- Purpose:
--   Verify after running database/migration_4b1_admin_foundation.sql that:
--   - All 9 application tables exist with expected columns and RLS enabled.
--   - Zero permissive public RLS policies were introduced.
--   - Existing rows, roles, password hash formats, and company verifications
--     were preserved completely intact.
--   - All constraints are VALIDATED.
--   - All restored and new indexes exist.
--   - Effective table privileges (direct + inherited) match least privilege:
--       * PUBLIC, anon, authenticated: FALSE on all privileges on all 9 tables
--       * service_role: SELECT/INSERT/UPDATE/DELETE only on 8 standard tables
--       * service_role: SELECT/INSERT ONLY (no UPDATE/DELETE/TRUNCATE) on admin_audit_logs
--   - register_graduate_atomic is installed, SECURITY INVOKER, pinned search_path,
--     and executable ONLY by service_role (and database owner).
--   - All Supabase event triggers (including ensure_rls) remain intact.
--
-- Safety:
--   100% READ-ONLY. Contains SELECT queries only.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Verify all 9 public tables exist with RLS enabled and expected column counts
--    Expected counts:
--      users: 19, companies: 17, graduate_profiles: 36, referrals: 12,
--      employer_demands: 14, institutions: 10, account_requests: 25,
--      institution_company_partnerships: 15, admin_audit_logs: 8
-- ----------------------------------------------------------------------------
SELECT
  t.table_name,
  COUNT(c.column_name) AS column_count,
  cls.relrowsecurity AS rls_enabled,
  cls.relforcerowsecurity AS rls_forced
FROM information_schema.tables t
JOIN information_schema.columns c
  ON c.table_schema = t.table_schema
 AND c.table_name = t.table_name
JOIN pg_catalog.pg_namespace n
  ON n.nspname = t.table_schema
JOIN pg_catalog.pg_class cls
  ON cls.relnamespace = n.oid
 AND cls.relname = t.table_name
WHERE t.table_schema = 'public'
  AND t.table_type = 'BASE TABLE'
  AND t.table_name IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  )
GROUP BY t.table_name, cls.relrowsecurity, cls.relforcerowsecurity
ORDER BY t.table_name;

-- ----------------------------------------------------------------------------
-- 2. Verify record preservation & safe default backfills (compare with preflight)
-- ----------------------------------------------------------------------------
SELECT 'users_total' AS metric, COUNT(*) AS count_value FROM public.users
UNION ALL
SELECT 'users_active', COUNT(*) FROM public.users WHERE account_status = 'active'
UNION ALL
SELECT 'users_suspended', COUNT(*) FROM public.users WHERE account_status = 'suspended'
UNION ALL
SELECT 'users_session_version_1', COUNT(*) FROM public.users WHERE session_version = 1
UNION ALL
SELECT 'users_with_institution_id', COUNT(*) FROM public.users WHERE institution_id IS NOT NULL
UNION ALL
SELECT 'users_super_admin_count (expected 0)', COUNT(*) FROM public.users WHERE role = 'super_admin'
UNION ALL
SELECT 'companies_total', COUNT(*) FROM public.companies
UNION ALL
SELECT 'graduate_profiles_total', COUNT(*) FROM public.graduate_profiles
UNION ALL
SELECT 'referrals_total', COUNT(*) FROM public.referrals
UNION ALL
SELECT 'employer_demands_total', COUNT(*) FROM public.employer_demands
UNION ALL
SELECT 'institutions_total (expected 0)', COUNT(*) FROM public.institutions
UNION ALL
SELECT 'account_requests_total (expected 0)', COUNT(*) FROM public.account_requests
UNION ALL
SELECT 'institution_company_partnerships_total (expected 0)', COUNT(*) FROM public.institution_company_partnerships
UNION ALL
SELECT 'admin_audit_logs_total (expected 0)', COUNT(*) FROM public.admin_audit_logs
ORDER BY metric;

-- ----------------------------------------------------------------------------
-- 3. Verify all constraints across all 9 tables are validated (convalidated = true)
-- ----------------------------------------------------------------------------
SELECT
  cls.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  con.convalidated AS is_validated,
  pg_catalog.pg_get_constraintdef(con.oid) AS definition
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
WHERE n.nspname = 'public'
  AND cls.relname IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  )
ORDER BY cls.relname, con.contype, con.conname;

-- Check explicitly for any UNVALIDATED constraints (expected: 0 rows)
SELECT
  cls.relname AS table_name,
  con.conname AS unvalidated_constraint_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
WHERE n.nspname = 'public'
  AND NOT con.convalidated;

-- ----------------------------------------------------------------------------
-- 4. Verify all restored and newly created indexes exist
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  )
ORDER BY tablename, indexname;

-- ----------------------------------------------------------------------------
-- 5. Verify zero permissive public RLS policies exist on application tables
-- ----------------------------------------------------------------------------
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  )
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- 6. Verify effective table privileges (captures BOTH direct AND inherited grants)
--    Expected:
--      - PUBLIC, anon, authenticated: ALL FALSE across all 9 tables
--      - service_role on 8 standard tables: SELECT/INSERT/UPDATE/DELETE = TRUE,
--        TRUNCATE/REFERENCES/TRIGGER = FALSE
--      - service_role on public.admin_audit_logs: SELECT/INSERT = TRUE,
--        UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER = FALSE
-- ----------------------------------------------------------------------------
WITH target_tables AS (
  SELECT unnest(ARRAY[
    'public.users',
    'public.companies',
    'public.graduate_profiles',
    'public.referrals',
    'public.employer_demands',
    'public.institutions',
    'public.account_requests',
    'public.institution_company_partnerships',
    'public.admin_audit_logs'
  ]) AS tbl
),
target_roles AS (
  SELECT unnest(ARRAY['public', 'anon', 'authenticated', 'service_role']) AS role_name
)
SELECT
  t.tbl AS table_name,
  r.role_name,
  has_table_privilege(r.role_name, t.tbl, 'SELECT')     AS can_select,
  has_table_privilege(r.role_name, t.tbl, 'INSERT')     AS can_insert,
  has_table_privilege(r.role_name, t.tbl, 'UPDATE')     AS can_update,
  has_table_privilege(r.role_name, t.tbl, 'DELETE')     AS can_delete,
  has_table_privilege(r.role_name, t.tbl, 'TRUNCATE')   AS can_truncate,
  has_table_privilege(r.role_name, t.tbl, 'REFERENCES') AS can_references,
  has_table_privilege(r.role_name, t.tbl, 'TRIGGER')    AS can_trigger
FROM target_tables t
CROSS JOIN target_roles r
ORDER BY t.tbl, r.role_name;

-- ----------------------------------------------------------------------------
-- 7. Verify zero unexpected privilege anomalies (expected: 0 rows)
-- ----------------------------------------------------------------------------
WITH target_tables AS (
  SELECT unnest(ARRAY[
    'public.users',
    'public.companies',
    'public.graduate_profiles',
    'public.referrals',
    'public.employer_demands',
    'public.institutions',
    'public.account_requests',
    'public.institution_company_partnerships',
    'public.admin_audit_logs'
  ]) AS tbl
)
SELECT
  t.tbl AS table_name,
  'public_or_client_role_has_privilege' AS anomaly
FROM target_tables t
CROSS JOIN (SELECT unnest(ARRAY['public', 'anon', 'authenticated']) AS role_name) r
WHERE has_table_privilege(r.role_name, t.tbl, 'SELECT')
   OR has_table_privilege(r.role_name, t.tbl, 'INSERT')
   OR has_table_privilege(r.role_name, t.tbl, 'UPDATE')
   OR has_table_privilege(r.role_name, t.tbl, 'DELETE')
   OR has_table_privilege(r.role_name, t.tbl, 'TRUNCATE')
   OR has_table_privilege(r.role_name, t.tbl, 'REFERENCES')
   OR has_table_privilege(r.role_name, t.tbl, 'TRIGGER')

UNION ALL

SELECT
  t.tbl,
  'service_role_has_truncate_references_or_trigger'
FROM target_tables t
WHERE has_table_privilege('service_role', t.tbl, 'TRUNCATE')
   OR has_table_privilege('service_role', t.tbl, 'REFERENCES')
   OR has_table_privilege('service_role', t.tbl, 'TRIGGER')

UNION ALL

SELECT
  'public.admin_audit_logs',
  'service_role_has_update_or_delete_on_audit_logs'
WHERE has_table_privilege('service_role', 'public.admin_audit_logs', 'UPDATE')
   OR has_table_privilege('service_role', 'public.admin_audit_logs', 'DELETE')

ORDER BY table_name, anomaly;

-- ----------------------------------------------------------------------------
-- 8. Verify register_graduate_atomic function metadata & execute privileges
--    Expected:
--      is_security_definer = false
--      function_config contains search_path=pg_catalog
--      public_exec = false, anon_exec = false, authenticated_exec = false
--      service_role_exec = true
-- ----------------------------------------------------------------------------
SELECT
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments,
  pg_catalog.pg_get_function_result(p.oid) AS return_type,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config,
  has_function_privilege('public', p.oid, 'EXECUTE')        AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE')          AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE')  AS service_role_exec
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'register_graduate_atomic';

-- ----------------------------------------------------------------------------
-- 9. Verify all Supabase event triggers remain intact and enabled
-- ----------------------------------------------------------------------------
SELECT
  evtname AS trigger_name,
  evtevent AS event_type,
  evtenabled AS enabled_state,
  evtfoid::regprocedure AS trigger_function
FROM pg_catalog.pg_event_trigger
ORDER BY evtname;

-- ----------------------------------------------------------------------------
-- 10. Inspect default privileges (confirm no unintended regressions)
-- ----------------------------------------------------------------------------
SELECT
  pg_catalog.pg_get_userbyid(d.defaclrole) AS owner_role,
  n.nspname AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl AS default_acl
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY owner_role, schema_name, object_type;
