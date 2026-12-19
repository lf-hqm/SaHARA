-- ============================================================================
-- SaHARA Step 4B.1 — Read-Only Pre-Migration Verification (Preflight Checks)
-- ============================================================================
-- Purpose:
--   Inspect live database version, integrity, constraints, index definitions,
--   direct & effective table/column privileges, explicit column ACLs, direct
--   and transitive inherited role memberships / SET ROLE paths, default
--   privileges, functions, event triggers, and naming conflicts BEFORE running
--   database/migration_4b1_admin_foundation.sql.
--
-- Compatibility:
--   Compatible with PostgreSQL 15, 16, and 17+ (version-gates PG16+ SET role
--   checks and PG17+ MAINTAIN privilege checks).
--
-- Safety:
--   100% READ-ONLY. Contains SELECT queries only. Never modifies schema,
--   privileges, or records. Never prints password hashes, credentials, or PII.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Server PostgreSQL version (informational — determines PG16/PG17 features)
-- ----------------------------------------------------------------------------
SELECT
  current_setting('server_version') AS server_version,
  current_setting('server_version_num')::INTEGER AS server_version_num,
  current_user AS executing_role;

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
-- 5. Data integrity checks (blockers must return 0 before running migration)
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

-- 5b. Employer users without a company_id association (review)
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

-- 5f. Graduate accounts without a linked graduate_profiles record (review)
SELECT
  'graduates_without_profile',
  COUNT(*)
FROM public.users u
LEFT JOIN public.graduate_profiles gp ON gp.user_id = u.id
WHERE u.role = 'graduate'
  AND gp.id IS NULL

UNION ALL

-- 5g. Graduate profiles linked to non-graduate users (review)
SELECT
  'graduate_profiles_with_non_graduate_user',
  COUNT(*)
FROM public.graduate_profiles gp
JOIN public.users u ON u.id = gp.user_id
WHERE u.role <> 'graduate'

UNION ALL

-- 5h. Existing password hashes not matching exact SaHARA scrypt format:
--     scrypt:<32 lowercase hex salt (16B)>:<128 lowercase hex derived key (64B)>
SELECT
  'users_with_unexpected_password_hash_format',
  COUNT(*)
FROM public.users
WHERE password_hash IS NULL
   OR password_hash !~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$'

UNION ALL

-- 5i. Unexpected user role values outside ('graduate','cedec_admin','employer') (BLOCKER)
SELECT
  'users_with_unexpected_role',
  COUNT(*)
FROM public.users
WHERE role NOT IN ('graduate', 'cedec_admin', 'employer')

UNION ALL

-- 5j. Unexpected existing super_admin account (BLOCKER — must be 0 pre-migration)
SELECT
  'existing_super_admin_users',
  COUNT(*)
FROM public.users
WHERE role = 'super_admin'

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
-- 7. Existing constraints on the 5 core tables (verify exact users.role CHECK)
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
-- 8. Existing indexes & M-005 comprehensive restored-index audit
-- ----------------------------------------------------------------------------
-- 8a. Full inventory of existing indexes on the 5 core tables (including validity)
SELECT
  tbl.relname AS table_name,
  idx.relname AS index_name,
  am.amname AS access_method,
  i.indisunique AS is_unique,
  i.indisprimary AS is_primary,
  i.indisvalid AS is_valid,
  i.indisready AS is_ready,
  pg_catalog.pg_get_expr(i.indpred, i.indrelid) AS predicate,
  pg_catalog.pg_get_indexdef(i.indexrelid) AS index_definition
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
JOIN pg_catalog.pg_am am ON am.oid = idx.relam
WHERE n.nspname = 'public'
  AND tbl.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
ORDER BY tbl.relname, idx.relname;

-- 8b. Check for ANY invalid or unready indexes across schema public (BLOCKER)
SELECT
  tbl.relname AS table_name,
  idx.relname AS invalid_index_name,
  i.indisvalid,
  i.indisready
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
WHERE n.nspname = 'public'
  AND (NOT i.indisvalid OR NOT i.indisready)
ORDER BY tbl.relname, idx.relname;

-- 8c. M-005 audit of the 7 restored repository indexes:
--     Detects same-named incompatible indexes (wrong table, columns, ordering,
--     uniqueness, predicate, access method, or invalid state) AND detects
--     differently-named equivalent indexes that would make restoration redundant.
WITH expected_restored_indexes (index_name, expected_table, expected_key_spec) AS (
  VALUES
    ('idx_users_role',                    'users',             '(role)'),
    ('idx_users_company_id',              'users',             '(company_id)'),
    ('idx_companies_verification_status', 'companies',         '(verification_status)'),
    ('idx_graduate_profiles_updated_at',  'graduate_profiles', '(updated_at DESC)'),
    ('idx_referrals_graduate_id',         'referrals',         '(graduate_id)'),
    ('idx_referrals_company_id',          'referrals',         '(company_id)'),
    ('idx_employer_demands_company_id',   'employer_demands',  '(company_id)')
),
existing_public_indexes AS (
  SELECT
    tbl.relname AS table_name,
    idx.relname AS index_name,
    am.amname AS access_method,
    i.indisunique AS is_unique,
    i.indisvalid AS is_valid,
    i.indisready AS is_ready,
    i.indpred IS NOT NULL AS has_predicate,
    pg_catalog.pg_get_indexdef(i.indexrelid) AS index_def
  FROM pg_catalog.pg_index i
  JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
  JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
  JOIN pg_catalog.pg_am am ON am.oid = idx.relam
  WHERE n.nspname = 'public'
)
SELECT
  e.index_name AS expected_index_name,
  e.expected_table,
  e.expected_key_spec,
  same_name.table_name AS existing_same_name_table,
  same_name.index_def AS existing_same_name_def,
  equiv.index_name AS redundant_equivalent_index_name,
  equiv.index_def AS redundant_equivalent_index_def,
  CASE
    WHEN same_name.index_name IS NOT NULL AND (
      same_name.table_name <> e.expected_table
      OR same_name.access_method <> 'btree'
      OR same_name.is_unique <> FALSE
      OR same_name.has_predicate <> FALSE
      OR same_name.is_valid <> TRUE
      OR same_name.is_ready <> TRUE
      OR same_name.index_def NOT LIKE ('% ON public.' || e.expected_table || ' USING btree ' || e.expected_key_spec)
    ) THEN 'BLOCKER: same-named index has incompatible definition'
    WHEN same_name.index_name IS NOT NULL THEN 'OK: exact compatible index already exists'
    WHEN equiv.index_name IS NOT NULL THEN 'BLOCKER: equivalent index with different name already exists (restoration would be redundant)'
    ELSE 'READY: missing and safe to restore'
  END AS audit_status
FROM expected_restored_indexes e
LEFT JOIN existing_public_indexes same_name
  ON same_name.index_name = e.index_name
LEFT JOIN existing_public_indexes equiv
  ON equiv.index_name <> e.index_name
 AND equiv.table_name = e.expected_table
 AND equiv.access_method = 'btree'
 AND equiv.has_predicate = FALSE
 AND equiv.is_valid = TRUE
 AND equiv.is_ready = TRUE
 AND equiv.index_def LIKE ('% ON public.' || e.expected_table || ' USING btree ' || e.expected_key_spec)
ORDER BY e.index_name;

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
-- 10. Direct table grants (from information_schema.role_table_grants)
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
-- 11. Effective table privileges (direct + PUBLIC + inherited; PG17 MAINTAIN-safe)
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
-- 12. Explicit column-level ACL grants (pg_attribute.attacl ONLY — distinct
--     from permissions inherited via table-level grants)
-- ----------------------------------------------------------------------------
SELECT
  cls.relname AS table_name,
  att.attname AS column_name,
  CASE
    WHEN acl.grantee = 0 THEN 'PUBLIC'
    ELSE pg_catalog.pg_get_userbyid(acl.grantee)
  END AS grantee,
  pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
  acl.privilege_type,
  acl.is_grantable
FROM pg_catalog.pg_attribute att
JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(att.attacl) AS acl
WHERE n.nspname = 'public'
  AND cls.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND att.attacl IS NOT NULL
ORDER BY cls.relname, att.attname, grantee, acl.privilege_type;

-- ----------------------------------------------------------------------------
-- 13. Effective column-level privileges for PUBLIC/anon/authenticated
--     (expected: 0 rows — catches both explicit column ACLs and table-derived grants)
-- ----------------------------------------------------------------------------
SELECT
  cls.relname AS table_name,
  att.attname AS column_name,
  r.role_name,
  has_column_privilege(r.role_name, cls.oid, att.attnum, 'SELECT')     AS can_select,
  has_column_privilege(r.role_name, cls.oid, att.attnum, 'INSERT')     AS can_insert,
  has_column_privilege(r.role_name, cls.oid, att.attnum, 'UPDATE')     AS can_update,
  has_column_privilege(r.role_name, cls.oid, att.attnum, 'REFERENCES') AS can_references
FROM pg_catalog.pg_attribute att
JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
CROSS JOIN (SELECT unnest(ARRAY['public', 'anon', 'authenticated']) AS role_name) r
WHERE n.nspname = 'public'
  AND cls.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
  AND att.attnum > 0
  AND NOT att.attisdropped
  AND (
    has_column_privilege(r.role_name, cls.oid, att.attnum, 'SELECT')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'INSERT')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'UPDATE')
    OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'REFERENCES')
  )
ORDER BY cls.relname, att.attname, r.role_name;

-- ----------------------------------------------------------------------------
-- 14. Direct AND transitive inherited role memberships & SET ROLE paths
--     (PG15-17 compatible; reports paths without modifying Supabase-managed roles)
-- ----------------------------------------------------------------------------
WITH RECURSIVE role_graph AS (
  SELECT
    m.oid AS start_oid,
    m.rolname AS start_role,
    p.oid AS target_oid,
    p.rolname AS target_role,
    1 AS depth,
    ARRAY[m.oid, p.oid] AS visited_oids,
    m.rolname || ' -> ' || p.rolname AS membership_path,
    am.admin_option
  FROM pg_catalog.pg_auth_members am
  JOIN pg_catalog.pg_roles m ON m.oid = am.member
  JOIN pg_catalog.pg_roles p ON p.oid = am.roleid
  WHERE m.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')

  UNION ALL

  SELECT
    g.start_oid,
    g.start_role,
    p.oid AS target_oid,
    p.rolname AS target_role,
    g.depth + 1 AS depth,
    g.visited_oids || p.oid AS visited_oids,
    g.membership_path || ' -> ' || p.rolname AS membership_path,
    am.admin_option
  FROM role_graph g
  JOIN pg_catalog.pg_auth_members am ON am.member = g.target_oid
  JOIN pg_catalog.pg_roles p ON p.oid = am.roleid
  WHERE NOT (p.oid = ANY(g.visited_oids))
    AND g.depth < 10
)
SELECT
  g.start_role,
  g.target_role AS inherited_or_reachable_role,
  g.depth,
  g.membership_path,
  pg_has_role(g.start_oid, g.target_oid, 'MEMBER') AS is_member,
  pg_has_role(g.start_oid, g.target_oid, 'USAGE')  AS inherits_privileges,
  CASE
    WHEN current_setting('server_version_num')::INTEGER >= 160000
      THEN pg_has_role(g.start_oid, g.target_oid, 'SET')
    ELSE pg_has_role(g.start_oid, g.target_oid, 'MEMBER')
  END AS can_set_role,
  g.admin_option
FROM role_graph g
ORDER BY g.start_role, g.depth, g.target_role;

-- Also show which roles are members OF anon, authenticated, or service_role
SELECT
  m.rolname AS member_role,
  p.rolname AS target_role,
  pg_has_role(m.oid, p.oid, 'USAGE') AS inherits_privileges,
  CASE
    WHEN current_setting('server_version_num')::INTEGER >= 160000
      THEN pg_has_role(m.oid, p.oid, 'SET')
    ELSE pg_has_role(m.oid, p.oid, 'MEMBER')
  END AS can_set_role,
  am.admin_option
FROM pg_catalog.pg_auth_members am
JOIN pg_catalog.pg_roles m ON m.oid = am.member
JOIN pg_catalog.pg_roles p ON p.oid = am.roleid
WHERE p.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY p.rolname, m.rolname;

-- ----------------------------------------------------------------------------
-- 15. Current default privileges in schema public (pg_default_acl)
-- ----------------------------------------------------------------------------
SELECT
  pg_catalog.pg_get_userbyid(d.defaclrole) AS owner_role,
  COALESCE(n.nspname, '(all schemas)') AS schema_name,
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
-- 16. Existing functions in schema public & their execute grants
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
-- 17. Existing event triggers (must remain completely untouched by migration)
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
-- 18. Potential naming conflicts with proposed new tables, columns, constraints,
--     functions, and new indexes (expected: 0 rows)
-- ----------------------------------------------------------------------------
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

SELECT
  'existing_register_graduate_atomic_function',
  p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')'
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'register_graduate_atomic'

UNION ALL

SELECT
  'conflicting_new_index',
  indexname
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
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
