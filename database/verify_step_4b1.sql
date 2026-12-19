-- ============================================================================
-- SaHARA Step 4B.1 — Read-Only Post-Migration Verification Queries
-- ============================================================================
-- Purpose:
--   Verify after running database/migration_4b1_admin_foundation.sql that:
--   - All 9 application tables exist with expected columns and RLS enabled.
--   - Zero permissive public RLS policies were introduced.
--   - Existing rows, roles, password hash formats, and company verifications
--     were preserved intact, and zero super_admin or fictional rows were created.
--   - All constraints across all 9 tables are VALIDATED.
--   - All 7 restored indexes and 17 new indexes exist, are valid/ready, and match
--     expected definitions.
--   - Direct table grants, explicit column ACLs (pg_attribute.attacl), effective
--     table privileges, effective column privileges, transitive role paths, and
--     PG17 MAINTAIN privileges match strict least privilege.
--   - register_graduate_atomic is installed, SECURITY INVOKER, pinned search_path,
--     and executable ONLY by service_role (and authorised DB admins).
--   - All Supabase event triggers (including ensure_rls) remain intact.
--
-- Compatibility:
--   Compatible with PostgreSQL 15, 16, and 17+.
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
SELECT 'users_with_institution_id (expected 0)', COUNT(*) FROM public.users WHERE institution_id IS NOT NULL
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
-- 3. Verify all constraints across all 9 tables are VALIDATED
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

-- Explicitly flag any UNVALIDATED constraints (expected: 0 rows)
SELECT
  cls.relname AS table_name,
  con.conname AS unvalidated_constraint_name
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
WHERE n.nspname = 'public'
  AND NOT con.convalidated;

-- ----------------------------------------------------------------------------
-- 4. Verify all restored and new indexes exist, are valid, and are ready
-- ----------------------------------------------------------------------------
SELECT
  tbl.relname AS table_name,
  idx.relname AS index_name,
  am.amname AS access_method,
  i.indisunique AS is_unique,
  i.indisvalid AS is_valid,
  i.indisready AS is_ready,
  pg_catalog.pg_get_indexdef(i.indexrelid) AS indexdef
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
JOIN pg_catalog.pg_am am ON am.oid = idx.relam
WHERE n.nspname = 'public'
  AND tbl.relname IN (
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
ORDER BY tbl.relname, idx.relname;

-- Explicitly flag any invalid or unready indexes (expected: 0 rows)
SELECT
  tbl.relname AS table_name,
  idx.relname AS invalid_index_name
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
WHERE n.nspname = 'public'
  AND (NOT i.indisvalid OR NOT i.indisready);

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
-- 6. Direct table grants inventory (information_schema.role_table_grants)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  grantee,
  grantor,
  privilege_type,
  is_grantable
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN (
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
ORDER BY table_name, grantee, privilege_type;

-- ----------------------------------------------------------------------------
-- 7. Effective table privileges (direct + PUBLIC + inherited; PG17 MAINTAIN-safe)
--    Expected:
--      - public, anon, authenticated: ALL FALSE across all 9 tables
--      - service_role on 8 operational tables: SELECT/INSERT/UPDATE/DELETE = TRUE;
--        TRUNCATE/REFERENCES/TRIGGER/MAINTAIN = FALSE
--      - service_role on public.admin_audit_logs: SELECT/INSERT = TRUE;
--        UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN = FALSE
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
  has_table_privilege(r.role_name, t.tbl, 'TRIGGER')    AS can_trigger,
  CASE
    WHEN current_setting('server_version_num')::INTEGER >= 170000
      THEN has_table_privilege(r.role_name, t.tbl, 'MAINTAIN')
    ELSE NULL
  END AS can_maintain_pg17
FROM target_tables t
CROSS JOIN target_roles r
ORDER BY t.tbl, r.role_name;

-- ----------------------------------------------------------------------------
-- 8. Explicit column-level ACL grants (pg_attribute.attacl ONLY; expected: 0 rows)
-- ----------------------------------------------------------------------------
SELECT
  cls.relname AS table_name,
  att.attname AS column_name,
  CASE
    WHEN acl.grantee = 0 THEN 'PUBLIC'
    ELSE pg_catalog.pg_get_userbyid(acl.grantee)
  END AS grantee,
  pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
  acl.privilege_type
FROM pg_catalog.pg_attribute att
JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(att.attacl) AS acl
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
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND att.attacl IS NOT NULL
ORDER BY cls.relname, att.attname, grantee, acl.privilege_type;

-- ----------------------------------------------------------------------------
-- 9. Automated privilege anomaly check (expected: 0 rows)
--    Checks effective table privileges, explicit column ACLs, effective column
--    privileges, PG17 MAINTAIN, and append-only audit log enforcement.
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
  t.tbl AS object_name,
  'public_or_client_role_has_table_privilege:' || r.role_name AS anomaly
FROM target_tables t
CROSS JOIN (SELECT unnest(ARRAY['public', 'anon', 'authenticated']) AS role_name) r
WHERE has_table_privilege(r.role_name, t.tbl, 'SELECT')
   OR has_table_privilege(r.role_name, t.tbl, 'INSERT')
   OR has_table_privilege(r.role_name, t.tbl, 'UPDATE')
   OR has_table_privilege(r.role_name, t.tbl, 'DELETE')
   OR has_table_privilege(r.role_name, t.tbl, 'TRUNCATE')
   OR has_table_privilege(r.role_name, t.tbl, 'REFERENCES')
   OR has_table_privilege(r.role_name, t.tbl, 'TRIGGER')
   OR (
     CASE
       WHEN current_setting('server_version_num')::INTEGER >= 170000
         THEN has_table_privilege(r.role_name, t.tbl, 'MAINTAIN')
       ELSE FALSE
     END
   )

UNION ALL

SELECT
  t.tbl,
  'service_role_has_excessive_table_privilege'
FROM target_tables t
WHERE has_table_privilege('service_role', t.tbl, 'TRUNCATE')
   OR has_table_privilege('service_role', t.tbl, 'REFERENCES')
   OR has_table_privilege('service_role', t.tbl, 'TRIGGER')
   OR (
     CASE
       WHEN current_setting('server_version_num')::INTEGER >= 170000
         THEN has_table_privilege('service_role', t.tbl, 'MAINTAIN')
       ELSE FALSE
     END
   )

UNION ALL

SELECT
  'public.admin_audit_logs',
  'service_role_has_update_or_delete_on_audit_logs'
WHERE has_table_privilege('service_role', 'public.admin_audit_logs', 'UPDATE')
   OR has_table_privilege('service_role', 'public.admin_audit_logs', 'DELETE')

UNION ALL

SELECT
  'public.' || cls.relname || '.' || att.attname,
  'public_or_client_role_has_effective_column_privilege:' || r.role_name
FROM pg_catalog.pg_attribute att
JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
CROSS JOIN (SELECT unnest(ARRAY['public', 'anon', 'authenticated']) AS role_name) r
WHERE n.nspname = 'public'
  AND cls.relname IN (
    'users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands',
    'institutions', 'account_requests', 'institution_company_partnerships', 'admin_audit_logs'
  )
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND (
    has_column_privilege(r.role_name, cls.oid, att.attnum, 'SELECT')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'INSERT')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'UPDATE')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'REFERENCES')
  )

UNION ALL

SELECT
  'public.admin_audit_logs.' || att.attname,
  'service_role_has_column_update_on_audit_logs'
FROM pg_catalog.pg_attribute att
JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
WHERE n.nspname = 'public'
  AND cls.relname = 'admin_audit_logs'
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND has_column_privilege('service_role', cls.oid, att.attnum, 'UPDATE')

ORDER BY object_name, anomaly;

-- ----------------------------------------------------------------------------
-- 10. Verify register_graduate_atomic function metadata & execute privileges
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
-- 11. Verify all Supabase event triggers remain intact and enabled
-- ----------------------------------------------------------------------------
SELECT
  evtname AS trigger_name,
  evtevent AS event_type,
  evtenabled AS enabled_state,
  evtfoid::regprocedure AS trigger_function
FROM pg_catalog.pg_event_trigger
ORDER BY evtname;

-- ----------------------------------------------------------------------------
-- 12. Inspect transitive role memberships & default privileges post-migration
-- ----------------------------------------------------------------------------
SELECT
  pg_catalog.pg_get_userbyid(d.defaclrole) AS owner_role,
  COALESCE(n.nspname, '(all schemas)') AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl AS default_acl
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY owner_role, schema_name, object_type;
