-- ============================================================================
-- SaHARA Step 4B.1 — Read-Only Pre-Migration Verification (Preflight Checks)
-- ============================================================================
-- Purpose:
--   Inspect live database integrity, constraints, indexes, permissions,
--   default privileges, inherited roles, functions, event triggers, and
--   naming conflicts BEFORE running database/migration_4b1_admin_foundation.sql.
--
-- Safety:
--   100% READ-ONLY. Contains SELECT queries only. Never modifies schema,
--   privileges, or records. Safe to execute in Supabase SQL Editor.
--   Avoids printing password hashes, credentials, or sensitive user PII.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Existing public tables & column counts (expected: 5 core tables, 83 cols)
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
GROUP BY t.table_name, cls.relrowsecurity, cls.relforcerowsecurity
ORDER BY t.table_name;

-- ----------------------------------------------------------------------------
-- 2. Existing record counts across all 5 core tables
-- ----------------------------------------------------------------------------
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM public.users
UNION ALL
SELECT 'companies', COUNT(*) FROM public.companies
UNION ALL
SELECT 'graduate_profiles', COUNT(*) FROM public.graduate_profiles
UNION ALL
SELECT 'referrals', COUNT(*) FROM public.referrals
UNION ALL
SELECT 'employer_demands', COUNT(*) FROM public.employer_demands
ORDER BY table_name;

-- ----------------------------------------------------------------------------
-- 3. Existing user role distribution
-- ----------------------------------------------------------------------------
SELECT
  role,
  COUNT(*) AS user_count
FROM public.users
GROUP BY role
ORDER BY role;

-- ----------------------------------------------------------------------------
-- 4. Existing company verification status distribution
-- ----------------------------------------------------------------------------
SELECT
  verification_status,
  background_checked,
  COUNT(*) AS company_count
FROM public.companies
GROUP BY verification_status, background_checked
ORDER BY verification_status, background_checked;

-- ----------------------------------------------------------------------------
-- 5. Data integrity checks (must return 0 before running migration)
-- ----------------------------------------------------------------------------
-- 5a. Invalid / orphaned users.company_id references (BLOCKER for FK creation)
SELECT
  'invalid_users_company_id' AS check_name,
  COUNT(*) AS issue_count
FROM public.users u
LEFT JOIN public.companies c ON c.id = u.company_id
WHERE u.company_id IS NOT NULL
  AND c.id IS NULL

UNION ALL

-- 5b. Employer users without a company_id association (informational / review)
SELECT
  'employers_without_company_id',
  COUNT(*)
FROM public.users u
WHERE u.role = 'employer'
  AND (u.company_id IS NULL OR BTRIM(u.company_id) = '')

UNION ALL

-- 5c. Non-employer users unexpectedly linked to a company_id (review)
SELECT
  'non_employers_with_company_id',
  COUNT(*)
FROM public.users u
WHERE u.role <> 'employer'
  AND u.company_id IS NOT NULL

UNION ALL

-- 5d. Duplicate normalized emails in users (BLOCKER for normalized unique index)
SELECT
  'duplicate_normalized_user_emails',
  COUNT(*)
FROM (
  SELECT LOWER(BTRIM(email)) AS norm_email
  FROM public.users
  GROUP BY LOWER(BTRIM(email))
  HAVING COUNT(*) > 1
) dup

UNION ALL

-- 5e. Users with non-normalized email casing or surrounding whitespace (review)
SELECT
  'non_normalized_user_emails',
  COUNT(*)
FROM public.users
WHERE email <> LOWER(BTRIM(email))

UNION ALL

-- 5f. Graduate accounts without a linked graduate_profiles record
SELECT
  'graduates_without_profile',
  COUNT(*)
FROM public.users u
LEFT JOIN public.graduate_profiles gp ON gp.user_id = u.id
WHERE u.role = 'graduate'
  AND gp.id IS NULL

UNION ALL

-- 5g. Graduate profiles linked to non-graduate users
SELECT
  'graduate_profiles_with_non_graduate_user',
  COUNT(*)
FROM public.graduate_profiles gp
JOIN public.users u ON u.id = gp.user_id
WHERE u.role <> 'graduate'

UNION ALL

-- 5h. Existing password hashes not matching expected scrypt format (review)
SELECT
  'users_with_unexpected_password_hash_format',
  COUNT(*)
FROM public.users
WHERE password_hash IS NULL
   OR password_hash NOT LIKE 'scrypt:%:%'

UNION ALL

-- 5i. Unexpected user role values outside ('graduate','cedec_admin','employer')
SELECT
  'users_with_unexpected_role',
  COUNT(*)
FROM public.users
WHERE role NOT IN ('graduate', 'cedec_admin', 'employer')

ORDER BY check_name;

-- ----------------------------------------------------------------------------
-- 6. Existing institution free-text completeness (graduate_profiles.institution)
--    Note: Free-text values are NEVER auto-converted into verified institution IDs.
-- ----------------------------------------------------------------------------
SELECT
  CASE
    WHEN institution IS NULL OR BTRIM(institution) = '' THEN '(blank)'
    ELSE BTRIM(institution)
  END AS free_text_institution,
  COUNT(*) AS graduate_profile_count
FROM public.graduate_profiles
GROUP BY 1
ORDER BY graduate_profile_count DESC, free_text_institution;

-- ----------------------------------------------------------------------------
-- 7. Existing constraints on the 5 core tables (inspect exact names & definitions)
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
  AND cls.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
ORDER BY cls.relname, con.contype, con.conname;

-- ----------------------------------------------------------------------------
-- 8. Existing indexes on the 5 core tables
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
ORDER BY tablename, indexname;

-- ----------------------------------------------------------------------------
-- 9. Existing RLS policies on public tables (expected: 0 policies)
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
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- 10. Direct table grants (all privilege types including TRUNCATE, REFERENCES, TRIGGER)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  grantee,
  grantor,
  privilege_type,
  is_grantable
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
ORDER BY table_name, grantee, privilege_type;

-- ----------------------------------------------------------------------------
-- 11. Effective table privileges (captures BOTH direct AND inherited grants)
-- ----------------------------------------------------------------------------
WITH target_tables AS (
  SELECT unnest(ARRAY[
    'public.users',
    'public.companies',
    'public.graduate_profiles',
    'public.referrals',
    'public.employer_demands'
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
-- 12. Column-level privileges on the 5 core tables (if any exist)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  column_name,
  grantee,
  grantor,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, column_name, grantee, privilege_type;

-- ----------------------------------------------------------------------------
-- 13. Relevant role memberships (inherited privilege paths)
-- ----------------------------------------------------------------------------
SELECT
  member_role.rolname AS member_role,
  parent_role.rolname AS inherited_role,
  am.admin_option
FROM pg_catalog.pg_auth_members am
JOIN pg_catalog.pg_roles member_role ON member_role.oid = am.member
JOIN pg_catalog.pg_roles parent_role ON parent_role.oid = am.roleid
WHERE member_role.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
   OR parent_role.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
ORDER BY member_role.rolname, parent_role.rolname;

-- ----------------------------------------------------------------------------
-- 14. Current default privileges in schema public (pg_default_acl)
-- ----------------------------------------------------------------------------
SELECT
  pg_catalog.pg_get_userbyid(d.defaclrole) AS owner_role,
  n.nspname AS schema_name,
  CASE d.defaclobjtype
    WHEN 'r' THEN 'TABLES'
    WHEN 'S' THEN 'SEQUENCES'
    WHEN 'f' THEN 'FUNCTIONS'
    WHEN 'T' THEN 'TYPES'
    WHEN 'n' THEN 'SCHEMAS'
    ELSE d.defaclobjtype::TEXT
  END AS object_type,
  d.defaclacl AS default_acl
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY owner_role, schema_name, object_type;

-- ----------------------------------------------------------------------------
-- 15. Existing functions in schema public & their execute grants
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
ORDER BY p.proname;

-- ----------------------------------------------------------------------------
-- 16. Existing event triggers (must remain completely untouched by migration)
-- ----------------------------------------------------------------------------
SELECT
  evtname AS trigger_name,
  evtevent AS event_type,
  evtenabled AS enabled_state,
  pg_catalog.pg_get_userbyid(evtowner) AS owner,
  evtfoid::regprocedure AS trigger_function
FROM pg_catalog.pg_event_trigger
ORDER BY evtname;

-- ----------------------------------------------------------------------------
-- 17. Potential naming conflicts with proposed tables, columns, constraints, indexes
-- ----------------------------------------------------------------------------
-- 17a. Proposed new table names (expected: 0 rows)
SELECT
  'conflicting_table' AS conflict_type,
  table_name AS object_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  )

UNION ALL

-- 17b. Proposed new column names on existing tables (expected: 0 rows)
SELECT
  'conflicting_column',
  table_name || '.' || column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'users' AND column_name IN (
      'account_status', 'session_version', 'institution_id', 'phone', 'job_title',
      'approved_at', 'approved_by', 'suspended_at', 'suspended_by', 'status_reason'
    ))
    OR (table_name = 'companies' AND column_name IN ('registration_number', 'website'))
    OR (table_name = 'referrals' AND column_name IN ('institution_id', 'referred_by_user_id'))
    OR (table_name = 'employer_demands' AND column_name IN ('institution_id'))
  )

UNION ALL

-- 17c. Proposed constraint names on existing tables (expected: 0 rows)
SELECT
  'conflicting_constraint',
  cls.relname || '.' || con.conname
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
WHERE n.nspname = 'public'
  AND con.conname IN (
    'chk_users_role',
    'chk_users_account_status',
    'chk_users_session_version',
    'chk_users_super_admin_unscoped',
    'fk_users_company_id',
    'fk_users_institution_id',
    'fk_users_approved_by',
    'fk_users_suspended_by',
    'fk_referrals_institution_id',
    'fk_referrals_referred_by_user_id',
    'fk_referrals_partnership',
    'fk_employer_demands_institution_id',
    'fk_employer_demands_partnership'
  )

UNION ALL

-- 17d. Proposed index names (expected: 0 rows)
SELECT
  'conflicting_index',
  indexname
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'idx_users_role',
    'idx_users_company_id',
    'idx_companies_verification_status',
    'idx_graduate_profiles_updated_at',
    'idx_referrals_graduate_id',
    'idx_referrals_company_id',
    'idx_employer_demands_company_id',
    'uq_users_normalized_email',
    'idx_users_account_status',
    'idx_users_institution_id',
    'uq_companies_registration_number',
    'uq_institutions_code',
    'uq_institutions_name_location',
    'idx_institutions_status',
    'uq_account_requests_pending_email',
    'idx_account_requests_queue',
    'idx_account_requests_reviewed_by',
    'idx_partnerships_company_status',
    'idx_partnerships_institution_status',
    'idx_referrals_institution_id',
    'idx_employer_demands_institution_id',
    'idx_admin_audit_logs_created_at',
    'idx_admin_audit_logs_actor',
    'idx_admin_audit_logs_target'
  )
ORDER BY conflict_type, object_name;
