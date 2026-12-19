-- =============================================================================
-- SaHARA — Step 5B.2: Read-Only Database Preflight Inspection
-- =============================================================================
-- Purpose:
--   Safely inspect the live Supabase PostgreSQL database BEFORE approving or
--   executing `database/migration_5b2_profile_foundation.sql`.
--
-- Safety guarantees:
--   - Strictly READ-ONLY (SELECT statements only; zero DDL, zero DML).
--   - Returns ONLY schema metadata, privilege metadata, and aggregate row counts.
--   - NEVER selects personal user data, emails, phone numbers, or password hashes.
--   - Compatible with PostgreSQL 15, 16, and 17+ (handles PG 17 MAINTAIN privilege).
-- =============================================================================

-- 1. PostgreSQL server version and PG 17+ MAINTAIN capability flag
SELECT
  '1_postgres_version' AS check_section,
  version() AS server_version,
  current_setting('server_version_num')::INTEGER AS server_version_num,
  (current_setting('server_version_num')::INTEGER >= 170000) AS supports_maintain_privilege,
  current_database() AS database_name,
  current_user AS executing_role;

-- 2. Existing public schema tables, RLS flags, and row-level ownership
SELECT
  '2_existing_tables_and_rls' AS check_section,
  c.relname AS table_name,
  pg_get_userbyid(c.relowner) AS table_owner,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (
    SELECT COUNT(*)
    FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname
  ) AS rls_policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
ORDER BY c.relname;

-- 3. Existing column definitions on the 5 core application tables (and any Step 5B.2 table if present)
SELECT
  '3_existing_columns' AS check_section,
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY table_name, ordinal_position;

-- 4. Existing constraints on the core tables
SELECT
  '4_existing_constraints' AS check_section,
  t.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  con.convalidated AS is_validated,
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class t ON t.oid = con.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY t.relname, con.contype, con.conname;

-- 5. Existing indexes on the core tables
SELECT
  '5_existing_indexes' AS check_section,
  tablename AS table_name,
  indexname AS index_name,
  indexdef AS index_definition
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY tablename, indexname;

-- 6. Direct table grants (including PUBLIC) on core application tables
SELECT
  '6_direct_table_grants' AS check_section,
  table_name,
  grantee,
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
    'graduate_private_profiles'
  )
ORDER BY table_name, grantee, privilege_type;

-- 7. Effective table privileges via has_table_privilege() (captures direct + PUBLIC + role inheritance)
--    Checks MAINTAIN only on PostgreSQL 17+ to avoid syntax/privilege errors on PG 15/16.
WITH target_tables AS (
  SELECT c.oid, c.relname AS table_name
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname IN (
      'users',
      'companies',
      'graduate_profiles',
      'referrals',
      'employer_demands',
      'graduate_private_profiles'
    )
),
target_roles AS (
  SELECT rolname
  FROM pg_roles
  WHERE rolname IN ('anon', 'authenticated', 'service_role')
),
priv_list AS (
  SELECT priv
  FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) AS priv
  UNION ALL
  SELECT 'MAINTAIN'
  WHERE current_setting('server_version_num')::INTEGER >= 170000
)
SELECT
  '7_effective_table_privileges' AS check_section,
  t.table_name,
  r.rolname AS role_name,
  p.priv AS privilege_type,
  has_table_privilege(r.rolname, t.oid, p.priv) AS has_effective_privilege
FROM target_tables t
CROSS JOIN target_roles r
CROSS JOIN priv_list p
WHERE has_table_privilege(r.rolname, t.oid, p.priv) = TRUE
ORDER BY t.table_name, r.rolname, p.priv;

-- 8. Direct column-level privileges on core tables (if any exist)
SELECT
  '8_column_privileges' AS check_section,
  table_name,
  column_name,
  grantee,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY table_name, column_name, grantee, privilege_type;

-- 9. Relevant role inheritance for anon, authenticated, and service_role
SELECT
  '9_role_memberships' AS check_section,
  member_role.rolname AS member_name,
  parent_role.rolname AS granted_role,
  am.admin_option
FROM pg_auth_members am
JOIN pg_roles member_role ON member_role.oid = am.member
JOIN pg_roles parent_role ON parent_role.oid = am.roleid
WHERE member_role.rolname IN ('anon', 'authenticated', 'service_role')
   OR parent_role.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY member_role.rolname, parent_role.rolname;

-- 10. Default privileges in public schema (reveals what newly created tables would automatically inherit)
SELECT
  '10_default_privileges' AS check_section,
  pg_get_userbyid(d.defaclrole) AS defacl_owner,
  COALESCE(n.nspname, '<global>') AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl::TEXT AS default_acl
FROM pg_default_acl d
LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY schema_name, defacl_owner, d.defaclobjtype;

-- 11. Existing registration RPC inspection (register_graduate_atomic)
SELECT
  '11_registration_rpc' AS check_section,
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_get_function_result(p.oid) AS return_type,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'register_graduate_atomic';

-- 12. Naming conflict check for proposed Step 5B.2 columns on graduate_profiles
WITH proposed_cols(column_name) AS (
  VALUES
    ('academic_stage'),
    ('opportunity_preference'),
    ('expected_graduation_month'),
    ('cgpa'),
    ('cgpa_scale'),
    ('headline'),
    ('current_location'),
    ('linkedin_url'),
    ('github_url'),
    ('other_links'),
    ('additional_education'),
    ('work_experiences'),
    ('projects'),
    ('activities_awards'),
    ('detailed_certifications')
)
SELECT
  '12_proposed_column_conflicts' AS check_section,
  pc.column_name AS proposed_column,
  c.data_type AS existing_data_type,
  c.is_nullable AS existing_nullable,
  c.column_default AS existing_default,
  (c.column_name IS NOT NULL) AS already_exists
FROM proposed_cols pc
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public'
 AND c.table_name = 'graduate_profiles'
 AND c.column_name = pc.column_name
ORDER BY pc.column_name;

-- 13. Naming conflict check for proposed Step 5B.2 private table and any unintended Step 4 tables
SELECT
  '13_table_conflict_and_step4_check' AS check_section,
  target_name AS checked_object_name,
  EXISTS (
    SELECT 1
    FROM information_schema.tables t
    WHERE t.table_schema = 'public' AND t.table_name = target_name
  ) AS currently_exists
FROM unnest(ARRAY[
  'graduate_private_profiles',
  'institutions',
  'registration_requests',
  'audit_logs',
  'super_admins'
]) AS target_name
ORDER BY target_name;

-- 14. Ownership & foreign key integrity check (orphaned graduate_profiles or duplicate (id, user_id))
SELECT
  '14_fk_and_ownership_integrity' AS check_section,
  (SELECT COUNT(*) FROM public.graduate_profiles gp LEFT JOIN public.users u ON u.id = gp.user_id WHERE u.id IS NULL) AS orphaned_graduate_profiles,
  (SELECT COUNT(*) FROM public.graduate_profiles WHERE user_id IS NULL OR id IS NULL) AS null_key_graduate_profiles,
  (SELECT COUNT(*) - COUNT(DISTINCT user_id) FROM public.graduate_profiles) AS duplicate_graduate_user_ids,
  (SELECT COUNT(*) FROM public.referrals r LEFT JOIN public.graduate_profiles gp ON gp.id = r.graduate_id WHERE gp.id IS NULL) AS orphaned_referrals_graduate,
  (SELECT COUNT(*) FROM public.referrals r LEFT JOIN public.companies c ON c.id = r.company_id WHERE c.id IS NULL) AS orphaned_referrals_company;

-- 15. Baseline aggregate record counts (compare with post-migration verify_step_5b2.sql)
SELECT
  '15_baseline_record_counts' AS check_section,
  (SELECT COUNT(*) FROM public.users) AS users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'graduate') AS graduate_users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'cedec_admin') AS cedec_users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'employer') AS employer_users_count,
  (SELECT COUNT(*) FROM public.companies) AS companies_count,
  (SELECT COUNT(*) FROM public.graduate_profiles) AS graduate_profiles_count,
  (SELECT COUNT(*) FROM public.referrals) AS referrals_count,
  (SELECT COUNT(*) FROM public.employer_demands) AS employer_demands_count;

-- 16. Current database size vs Supabase Free-tier 500 MB limit
SELECT
  '16_database_size_check' AS check_section,
  pg_database_size(current_database()) AS database_bytes,
  pg_size_pretty(pg_database_size(current_database())) AS database_size_pretty,
  ROUND((pg_database_size(current_database())::NUMERIC / (500 * 1024 * 1024)) * 100, 2) AS pct_of_500mb_free_limit;
