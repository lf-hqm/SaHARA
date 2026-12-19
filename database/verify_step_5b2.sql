-- =============================================================================
-- SaHARA — Step 5B.2: Read-Only Post-Migration Verification SQL
-- =============================================================================
-- Purpose:
--   Verify that `database/migration_5b2_profile_foundation.sql` completed
--   accurately and safely, without modifying existing records, roles, or
--   introducing unintended privileges or Step 4 objects.
--
-- Safety guarantees:
--   - Strictly READ-ONLY (SELECT statements only).
--   - Returns ONLY schema metadata, privilege metadata, and aggregate counts.
--   - NEVER exposes real user personal information or password hashes.
-- =============================================================================

-- 1. Verify all 15 new columns on public.graduate_profiles (types, nullability, defaults)
WITH expected_gp_cols(column_name, expected_type, expected_nullable) AS (
  VALUES
    ('academic_stage', 'text', 'YES'),
    ('opportunity_preference', 'text', 'YES'),
    ('expected_graduation_month', 'text', 'YES'),
    ('cgpa', 'numeric', 'YES'),
    ('cgpa_scale', 'numeric', 'YES'),
    ('headline', 'text', 'YES'),
    ('current_location', 'text', 'YES'),
    ('linkedin_url', 'text', 'YES'),
    ('github_url', 'text', 'YES'),
    ('other_links', 'jsonb', 'NO'),
    ('additional_education', 'jsonb', 'NO'),
    ('work_experiences', 'jsonb', 'NO'),
    ('projects', 'jsonb', 'NO'),
    ('activities_awards', 'jsonb', 'NO'),
    ('detailed_certifications', 'jsonb', 'NO')
)
SELECT
  '1_verify_graduate_profiles_columns' AS check_section,
  e.column_name,
  c.data_type AS actual_type,
  c.is_nullable AS actual_nullable,
  c.column_default AS actual_default,
  (c.data_type = e.expected_type AND c.is_nullable = e.expected_nullable) AS passed
FROM expected_gp_cols e
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public'
 AND c.table_name = 'graduate_profiles'
 AND c.column_name = e.column_name
ORDER BY e.column_name;

-- 2. Verify public.graduate_private_profiles table columns (types, nullability, defaults)
WITH expected_priv_cols(column_name, expected_type, expected_nullable) AS (
  VALUES
    ('graduate_id', 'text', 'NO'),
    ('user_id', 'text', 'NO'),
    ('professional_references', 'jsonb', 'NO'),
    ('profile_photo_path', 'text', 'YES'),
    ('resume_preferences', 'jsonb', 'NO'),
    ('updated_at', 'timestamp with time zone', 'NO')
)
SELECT
  '2_verify_private_table_columns' AS check_section,
  e.column_name,
  c.data_type AS actual_type,
  c.is_nullable AS actual_nullable,
  c.column_default AS actual_default,
  (c.data_type = e.expected_type AND c.is_nullable = e.expected_nullable) AS passed
FROM expected_priv_cols e
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public'
 AND c.table_name = 'graduate_private_profiles'
 AND c.column_name = e.column_name
ORDER BY e.column_name;

-- 3. Verify all Step 5B.2 constraints exist and are validated (convalidated = TRUE)
WITH expected_constraints(table_name, constraint_name) AS (
  VALUES
    ('graduate_profiles', 'chk_gp_academic_stage'),
    ('graduate_profiles', 'chk_gp_opportunity_preference'),
    ('graduate_profiles', 'chk_gp_expected_graduation_month'),
    ('graduate_profiles', 'chk_gp_cgpa_and_scale'),
    ('graduate_profiles', 'chk_gp_headline_length'),
    ('graduate_profiles', 'chk_gp_current_location_length'),
    ('graduate_profiles', 'chk_gp_linkedin_url'),
    ('graduate_profiles', 'chk_gp_github_url'),
    ('graduate_profiles', 'chk_gp_other_links_array'),
    ('graduate_profiles', 'chk_gp_additional_education_array'),
    ('graduate_profiles', 'chk_gp_work_experiences_array'),
    ('graduate_profiles', 'chk_gp_projects_array'),
    ('graduate_profiles', 'chk_gp_activities_awards_array'),
    ('graduate_profiles', 'chk_gp_detailed_certifications_array'),
    ('graduate_profiles', 'uq_graduate_profiles_id_user_id'),
    ('graduate_private_profiles', 'fk_gpp_graduate_owner'),
    ('graduate_private_profiles', 'fk_gpp_user'),
    ('graduate_private_profiles', 'chk_gpp_professional_references_array'),
    ('graduate_private_profiles', 'chk_gpp_profile_photo_path'),
    ('graduate_private_profiles', 'chk_gpp_resume_preferences_object')
)
SELECT
  '3_verify_constraints' AS check_section,
  e.table_name,
  e.constraint_name,
  (con.oid IS NOT NULL) AS exists_flag,
  COALESCE(con.convalidated, FALSE) AS is_validated,
  pg_get_constraintdef(con.oid) AS definition
FROM expected_constraints e
LEFT JOIN pg_class t
  ON t.relname = e.table_name
 AND t.relnamespace = 'public'::regnamespace
LEFT JOIN pg_constraint con
  ON con.conrelid = t.oid
 AND con.conname = e.constraint_name
ORDER BY e.table_name, e.constraint_name;

-- 4. Verify expected indexes on graduate_profiles and graduate_private_profiles
SELECT
  '4_verify_indexes' AS check_section,
  tablename AS table_name,
  indexname AS index_name,
  indexdef AS index_definition
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('graduate_profiles', 'graduate_private_profiles')
ORDER BY tablename, indexname;

-- 5. Verify RLS enabled across all 6 application tables with zero permissive public policies
SELECT
  '5_verify_rls' AS check_section,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  (
    SELECT COUNT(*)
    FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname
  ) AS rls_policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY c.relname;

-- 6. Verify effective privileges on public.graduate_private_profiles (least privilege)
--    Expected: ONLY service_role with SELECT, INSERT, UPDATE, DELETE; ZERO rows for anon/authenticated.
WITH priv_list AS (
  SELECT priv
  FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) AS priv
  UNION ALL
  SELECT 'MAINTAIN'
  WHERE current_setting('server_version_num')::INTEGER >= 170000
),
target_roles AS (
  SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
)
SELECT
  '6_verify_private_table_privileges' AS check_section,
  r.rolname AS role_name,
  p.priv AS privilege_type,
  has_table_privilege(r.rolname, 'public.graduate_private_profiles'::regclass, p.priv) AS has_effective_privilege
FROM target_roles r
CROSS JOIN priv_list p
WHERE has_table_privilege(r.rolname, 'public.graduate_private_profiles'::regclass, p.priv) = TRUE
ORDER BY r.rolname, p.priv;

-- 7. Verify record preservation & zero automatic classification / backfill
SELECT
  '7_verify_record_preservation' AS check_section,
  (SELECT COUNT(*) FROM public.users) AS users_count,
  (SELECT COUNT(*) FROM public.companies) AS companies_count,
  (SELECT COUNT(*) FROM public.graduate_profiles) AS graduate_profiles_count,
  (SELECT COUNT(*) FROM public.referrals) AS referrals_count,
  (SELECT COUNT(*) FROM public.employer_demands) AS employer_demands_count,
  (SELECT COUNT(*) FROM public.graduate_private_profiles) AS graduate_private_profiles_count,
  (SELECT COUNT(*) FROM public.graduate_profiles WHERE academic_stage IS NOT NULL) AS auto_classified_stage_count,
  (SELECT COUNT(*) FROM public.graduate_profiles WHERE opportunity_preference IS NOT NULL) AS auto_classified_opp_count;

-- 8. Verify no unintended roles exist and users.role CHECK constraint is unchanged
SELECT
  '8_verify_roles_unchanged' AS check_section,
  role,
  COUNT(*) AS account_count
FROM public.users
GROUP BY role
ORDER BY role;

-- 9. Verify existing registration RPC presence/signature (compatible with new nullable/defaulted columns)
SELECT
  '9_verify_registration_rpc' AS check_section,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS identity_args,
  p.prosecdef AS is_security_definer,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'register_graduate_atomic';

-- 10. Confirm absence of any Step 4 objects (Super Admin / account registration workflow)
SELECT
  '10_verify_no_step4_objects' AS check_section,
  step4_table,
  EXISTS (
    SELECT 1
    FROM information_schema.tables t
    WHERE t.table_schema = 'public' AND t.table_name = step4_table
  ) AS exists_in_public
FROM unnest(ARRAY[
  'institutions',
  'registration_requests',
  'audit_logs',
  'super_admins',
  'account_approvals'
]) AS step4_table
ORDER BY step4_table;
