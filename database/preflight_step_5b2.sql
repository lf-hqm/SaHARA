-- =============================================================================
-- SaHARA — Step 5B.2c: Read-Only Database Preflight Inspection (Revised)
-- =============================================================================
-- Purpose:
--   Safely inspect the live Supabase PostgreSQL database BEFORE authorising or
--   executing `database/migration_5b2_profile_foundation.sql` (Step 5B.3).
--
-- Safety guarantees:
--   - Wrapped in an explicit READ ONLY transaction (`BEGIN TRANSACTION READ ONLY`).
--   - Zero DDL, zero DML, zero temporary tables, zero function invocations that
--     mutate state, zero INSERT/UPDATE/DELETE/CREATE/ALTER/DROP/TRUNCATE/GRANT/REVOKE.
--   - Returns ONLY schema metadata, privilege metadata, and aggregate counts.
--   - NEVER selects personal user data, emails, phone numbers, password hashes,
--     or environment secrets.
--   - Compatible with PostgreSQL 15, 16, and 17+ (conditionally inspects the
--     PostgreSQL 17+ `MAINTAIN` privilege only when `server_version_num >= 170000`).
--
-- Supabase SQL Editor tip:
--   Because Supabase SQL Editor sometimes displays only the final result set when
--   multiple SELECT statements run together, copy-pasteable numbered query blocks
--   matching Checks 01 through 20 are also provided in
--   `database/STEP_5B2_MIGRATION_GUIDE.md`.
-- =============================================================================

BEGIN TRANSACTION READ ONLY;

-- -----------------------------------------------------------------------------
-- CHECK 01: PostgreSQL Version, Server Capability, Database & Executing Role
-- -----------------------------------------------------------------------------
SELECT
  '01_postgres_version_and_role' AS check_id,
  'PostgreSQL version, PG 17 MAINTAIN support, and executing role' AS check_name,
  CASE
    WHEN current_setting('server_version_num')::INTEGER >= 150000 THEN 'PASS'
    ELSE 'WARNING'
  END AS status,
  version() AS server_version,
  current_setting('server_version_num')::INTEGER AS server_version_num,
  (current_setting('server_version_num')::INTEGER >= 170000) AS supports_maintain_privilege,
  current_database() AS database_name,
  current_user AS executing_role,
  session_user AS session_role;

-- -----------------------------------------------------------------------------
-- CHECK 02: Core Application Tables, Ownership, RLS, Policies, Triggers & Rules
-- -----------------------------------------------------------------------------
WITH expected_core(table_name) AS (
  VALUES
    ('users'),
    ('companies'),
    ('graduate_profiles'),
    ('referrals'),
    ('employer_demands')
),
observed_tables AS (
  SELECT
    c.oid,
    c.relname AS table_name,
    pg_get_userbyid(c.relowner) AS table_owner,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced,
    (SELECT COUNT(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS rls_policy_count,
    (SELECT COUNT(*) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND NOT tg.tgisinternal) AS custom_trigger_count,
    (SELECT COUNT(*) FROM pg_rewrite rw WHERE rw.ev_class = c.oid AND rw.rulename <> '_RETURN') AS custom_rule_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
)
SELECT
  '02_core_tables_rls_triggers_rules' AS check_id,
  'Core application tables, ownership, RLS, policies, triggers, and rules' AS check_name,
  COALESCE(e.table_name, o.table_name) AS table_name,
  (e.table_name IS NOT NULL) AS is_core_table,
  (o.oid IS NOT NULL) AS table_exists,
  o.table_owner,
  o.rls_enabled,
  o.rls_forced,
  o.rls_policy_count,
  o.custom_trigger_count,
  o.custom_rule_count,
  CASE
    WHEN e.table_name IS NOT NULL AND o.oid IS NULL THEN 'FAIL'
    WHEN e.table_name IS NOT NULL AND (o.rls_enabled IS DISTINCT FROM TRUE OR o.rls_policy_count > 0) THEN 'REVIEW'
    WHEN e.table_name IS NULL AND o.table_name IN (
      'graduate_private_profiles', 'institutions', 'account_requests',
      'registration_requests', 'admin_audit_logs', 'audit_logs',
      'super_admins', 'account_approvals', 'institution_company_partnerships'
    ) THEN 'FAIL'
    WHEN o.custom_trigger_count > 0 OR o.custom_rule_count > 0 THEN 'REVIEW'
    WHEN e.table_name IS NULL THEN 'REVIEW'
    ELSE 'PASS'
  END AS status
FROM expected_core e
FULL OUTER JOIN observed_tables o ON o.table_name = e.table_name
ORDER BY is_core_table DESC, table_name;

-- -----------------------------------------------------------------------------
-- CHECK 03: Exact Account Role Column & Constraint Verification (DB5-001)
--   Permitted roles MUST be EXACTLY: 'graduate', 'cedec_admin', 'employer'.
--   Inspects column type, nullability, generated/identity flags, exact conkey
--   binding, convalidated=TRUE, and canonical normalized constraint set without
--   relying on substring matching or inserting any test rows.
-- -----------------------------------------------------------------------------
WITH role_col AS (
  SELECT
    c.oid AS table_oid,
    a.attnum AS role_attnum,
    format_type(a.atttypid, a.atttypmod) AS formatted_type,
    a.attnotnull AS is_not_null,
    a.attgenerated AS generated_kind,
    a.attidentity AS identity_kind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE n.nspname = 'public'
    AND c.relname = 'users'
    AND a.attname = 'role'
    AND a.attnum > 0
    AND NOT a.attisdropped
),
role_checks AS (
  SELECT
    con.oid AS con_oid,
    con.conname,
    con.convalidated,
    con.conkey,
    pg_get_constraintdef(con.oid) AS raw_def,
    -- Strip leading CHECK, benign ::text casts (using PostgreSQL ARE negative lookahead,
    -- NOT \b which matches ASCII backspace 0x08 in PostgreSQL regexes), and collapse whitespace
    btrim(
      regexp_replace(
        regexp_replace(
          regexp_replace(pg_get_constraintdef(con.oid), '^CHECK[[:space:]]+', '', 'i'),
          '::text(?![A-Za-z0-9_])',
          '',
          'gi'
        ),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ) AS norm_def
  FROM pg_constraint con
  JOIN role_col rc ON rc.table_oid = con.conrelid
  WHERE con.contype = 'c'
    AND rc.role_attnum = ANY(con.conkey)
),
parsed_checks AS (
  SELECT
    rck.*,
    -- Match ONLY canonical single-column exact equality/set forms on `role`
    (
      rck.norm_def ~ '^\({0,2}role = ANY \(ARRAY\[(''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\]\)\){0,2}$'
      OR rck.norm_def ~ '^\({0,2}role IN \((''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\)\){0,2}$'
      OR rck.norm_def ~ '^\({0,2}\(?role = ''[a-z0-9_]+''\)?( OR \(?role = ''[a-z0-9_]+''\)?)*\){0,2}$'
    ) AS matches_canonical_form,
    (
      SELECT ARRAY_AGG(m[1] ORDER BY m[1])
      FROM regexp_matches(rck.norm_def, '''([a-z0-9_]+)''', 'g') AS m
    ) AS sorted_literals,
    (
      SELECT ARRAY_AGG(DISTINCT m[1] ORDER BY m[1])
      FROM regexp_matches(rck.norm_def, '''([a-z0-9_]+)''', 'g') AS m
    ) AS distinct_sorted_literals
  FROM role_checks rck
)
SELECT
  '03_exact_users_role_constraint' AS check_id,
  'Exact public.users.role column and 3-role CHECK constraint (DB5-001)' AS check_name,
  rc.formatted_type AS role_column_type,
  rc.is_not_null AS role_is_not_null,
  rc.generated_kind AS role_generated,
  rc.identity_kind AS role_identity,
  (SELECT COUNT(*) FROM parsed_checks) AS role_check_constraint_count,
  pc.conname AS constraint_name,
  pc.convalidated AS is_validated,
  pc.matches_canonical_form,
  pc.distinct_sorted_literals AS permitted_roles_extracted,
  pc.raw_def AS raw_constraint_definition,
  CASE
    WHEN rc.table_oid IS NULL THEN 'FAIL'
    WHEN rc.formatted_type IS DISTINCT FROM 'text' OR rc.is_not_null IS DISTINCT FROM TRUE
         OR rc.generated_kind IS DISTINCT FROM ''::pg_catalog."char"
         OR rc.identity_kind IS DISTINCT FROM ''::pg_catalog."char" THEN 'FAIL'
    WHEN (SELECT COUNT(*) FROM parsed_checks) <> 1 THEN 'FAIL'
    WHEN pc.convalidated IS DISTINCT FROM TRUE THEN 'FAIL'
    WHEN array_length(pc.conkey, 1) <> 1 THEN 'FAIL'
    WHEN pc.matches_canonical_form IS DISTINCT FROM TRUE THEN 'FAIL'
    WHEN pc.sorted_literals IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate'] THEN 'FAIL'
    WHEN pc.distinct_sorted_literals IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate'] THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM role_col rc
LEFT JOIN parsed_checks pc ON TRUE;

-- -----------------------------------------------------------------------------
-- CHECK 04: Existing Key Column Types & Nullability (graduate_profiles & users)
-- -----------------------------------------------------------------------------
WITH expected_keys(table_name, column_name, expected_type, expected_not_null) AS (
  VALUES
    ('users', 'id', 'text', TRUE),
    ('users', 'role', 'text', TRUE),
    ('graduate_profiles', 'id', 'text', TRUE),
    ('graduate_profiles', 'user_id', 'text', TRUE)
)
SELECT
  '04_baseline_key_columns' AS check_id,
  'Baseline key column definitions (exact type, nullability, non-generated)' AS check_name,
  ek.table_name,
  ek.column_name,
  format_type(a.atttypid, a.atttypmod) AS actual_formatted_type,
  a.attnotnull AS actual_not_null,
  a.attgenerated AS actual_generated,
  a.attidentity AS actual_identity,
  CASE
    WHEN a.attnum IS NULL THEN 'FAIL'
    WHEN format_type(a.atttypid, a.atttypmod) <> ek.expected_type THEN 'FAIL'
    WHEN a.attnotnull IS DISTINCT FROM ek.expected_not_null THEN 'FAIL'
    WHEN a.attgenerated IS DISTINCT FROM ''::pg_catalog."char"
         OR a.attidentity IS DISTINCT FROM ''::pg_catalog."char" THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM expected_keys ek
LEFT JOIN pg_class c
  ON c.relname = ek.table_name
 AND c.relnamespace = 'public'::regnamespace
LEFT JOIN pg_attribute a
  ON a.attrelid = c.oid
 AND a.attname = ek.column_name
 AND a.attnum > 0
 AND NOT a.attisdropped
ORDER BY ek.table_name, ek.column_name;

-- -----------------------------------------------------------------------------
-- CHECK 05: Complete Column Catalog on Core Application Tables (with typmod/defaults)
-- -----------------------------------------------------------------------------
SELECT
  '05_existing_column_definitions' AS check_id,
  'Complete existing column definitions (type, typmod, precision/scale, nullability, default, generated/identity)' AS check_name,
  c.relname AS table_name,
  a.attnum AS ordinal_position,
  a.attname AS column_name,
  format_type(a.atttypid, a.atttypmod) AS formatted_type,
  a.atttypmod AS type_modifier,
  a.attnotnull AS is_not_null,
  pg_get_expr(ad.adbin, ad.adrelid) AS default_expression,
  a.attgenerated AS generated_kind,
  a.attidentity AS identity_kind
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid
LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND c.relname IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
  AND a.attnum > 0
  AND NOT a.attisdropped
ORDER BY c.relname, a.attnum;

-- -----------------------------------------------------------------------------
-- CHECK 06: Existing Constraints & Validation Status on Core Tables
-- -----------------------------------------------------------------------------
SELECT
  '06_existing_constraints' AS check_id,
  'Existing constraints, referenced tables, FK actions, deferrability, and validation status' AS check_name,
  t.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  con.convalidated AS is_validated,
  con.condeferrable AS is_deferrable,
  con.condeferred AS initially_deferred,
  CASE con.confupdtype
    WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' ELSE NULL
  END AS fk_on_update,
  CASE con.confdeltype
    WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' ELSE NULL
  END AS fk_on_delete,
  pg_get_constraintdef(con.oid) AS constraint_definition,
  CASE WHEN con.convalidated THEN 'PASS' ELSE 'WARNING' END AS status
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

-- -----------------------------------------------------------------------------
-- CHECK 07: Existing Indexes on Core Tables (Columns, Access Method, Validity)
-- -----------------------------------------------------------------------------
SELECT
  '07_existing_indexes' AS check_id,
  'Existing indexes, access method, uniqueness, validity, readiness, and predicate' AS check_name,
  tbl.relname AS table_name,
  idx.relname AS index_name,
  am.amname AS access_method,
  i.indisprimary AS is_primary,
  i.indisunique AS is_unique,
  i.indisvalid AS is_valid,
  i.indisready AS is_ready,
  pg_get_expr(i.indpred, i.indrelid) AS partial_predicate,
  pg_get_indexdef(i.indexrelid) AS index_definition,
  CASE WHEN i.indisvalid AND i.indisready THEN 'PASS' ELSE 'FAIL' END AS status
FROM pg_index i
JOIN pg_class idx ON idx.oid = i.indexrelid
JOIN pg_class tbl ON tbl.oid = i.indrelid
JOIN pg_namespace n ON n.oid = tbl.relnamespace
JOIN pg_am am ON am.oid = idx.relam
WHERE n.nspname = 'public'
  AND tbl.relname IN (
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'graduate_private_profiles'
  )
ORDER BY tbl.relname, idx.relname;

-- -----------------------------------------------------------------------------
-- CHECK 08: Direct Table ACL Entries (including PUBLIC & Grant Options)
-- -----------------------------------------------------------------------------
SELECT
  '08_direct_table_acls' AS check_id,
  'Direct table ACL entries (including PUBLIC and WITH GRANT OPTION)' AS check_name,
  c.relname AS table_name,
  CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(acl.grantee) END AS grantee,
  acl.privilege_type,
  acl.is_grantable,
  CASE
    WHEN acl.grantee = 0 THEN 'REVIEW'
    WHEN pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated') THEN 'REVIEW'
    WHEN pg_get_userbyid(acl.grantee) = 'service_role'
         AND (acl.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE') OR acl.is_grantable) THEN 'REVIEW'
    ELSE 'PASS'
  END AS status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS acl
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
ORDER BY c.relname, grantee, acl.privilege_type;

-- -----------------------------------------------------------------------------
-- CHECK 09: Effective Table Privileges (Actual Roles + PUBLIC ACL OID 0; PG 17 Safe)
--   DB5-009: PUBLIC is a pseudo-grantee (OID 0 in relacl), NOT a PostgreSQL role;
--   inspect PUBLIC via aclexplode(COALESCE(relacl, acldefault('r', relowner)))
--   and retain has_table_privilege() for actual roles (anon, authenticated, service_role).
-- -----------------------------------------------------------------------------
WITH target_tables AS (
  SELECT c.oid, c.relname AS table_name, c.relacl, c.relowner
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
  SELECT 'PUBLIC'::TEXT AS role_name
  UNION ALL
  SELECT rolname::TEXT FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
),
priv_list AS (
  SELECT priv
  FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) AS priv
  UNION ALL
  SELECT 'MAINTAIN'
  WHERE current_setting('server_version_num')::INTEGER >= 170000
),
evaluated AS (
  SELECT
    t.table_name,
    r.role_name,
    p.priv AS privilege_type,
    CASE
      WHEN r.role_name = 'PUBLIC' THEN EXISTS (
        SELECT 1
        FROM aclexplode(COALESCE(t.relacl, acldefault('r', t.relowner))) AS acl
        WHERE acl.grantee = 0
          AND acl.privilege_type = p.priv
      )
      ELSE has_table_privilege(r.role_name, t.oid, p.priv)
    END AS has_effective_privilege,
    CASE
      WHEN r.role_name = 'PUBLIC' THEN EXISTS (
        SELECT 1
        FROM aclexplode(COALESCE(t.relacl, acldefault('r', t.relowner))) AS acl
        WHERE acl.grantee = 0
          AND acl.privilege_type = p.priv
          AND acl.is_grantable = TRUE
      )
      ELSE has_table_privilege(r.role_name, t.oid, p.priv || ' WITH GRANT OPTION')
    END AS has_grant_option
  FROM target_tables t
  CROSS JOIN target_roles r
  CROSS JOIN priv_list p
)
SELECT
  '09_effective_table_privileges' AS check_id,
  'Effective table privileges for PUBLIC (ACL OID 0), anon, authenticated, and service_role' AS check_name,
  e.table_name,
  e.role_name,
  e.privilege_type,
  e.has_effective_privilege,
  e.has_grant_option,
  CASE
    WHEN e.role_name IN ('PUBLIC', 'anon', 'authenticated') THEN 'REVIEW'
    WHEN e.role_name = 'service_role'
         AND e.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
         AND NOT e.has_grant_option THEN 'PASS'
    ELSE 'REVIEW'
  END AS status
FROM evaluated e
WHERE e.has_effective_privilege = TRUE
ORDER BY e.table_name, e.role_name, e.privilege_type;

-- -----------------------------------------------------------------------------
-- CHECK 10: Explicit Column-Level Privileges on Core Tables
-- -----------------------------------------------------------------------------
SELECT
  '10_column_privileges' AS check_id,
  'Explicit column-level privileges (including grant options)' AS check_name,
  c.relname AS table_name,
  a.attname AS column_name,
  CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(acl.grantee) END AS grantee,
  acl.privilege_type,
  acl.is_grantable,
  CASE
    WHEN acl.grantee = 0 OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role')
      THEN 'REVIEW'
    ELSE 'PASS'
  END AS status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid
CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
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
  AND a.attnum > 0
  AND NOT a.attisdropped
  AND a.attacl IS NOT NULL
ORDER BY c.relname, a.attname, grantee, acl.privilege_type;

-- -----------------------------------------------------------------------------
-- CHECK 11: Relevant Role Memberships & Inheritance
-- -----------------------------------------------------------------------------
SELECT
  '11_role_memberships' AS check_id,
  'Role inheritance affecting anon, authenticated, and service_role (informational — never modify)' AS check_name,
  member_role.rolname AS member_name,
  parent_role.rolname AS granted_role,
  am.admin_option,
  'REVIEW' AS status
FROM pg_auth_members am
JOIN pg_roles member_role ON member_role.oid = am.member
JOIN pg_roles parent_role ON parent_role.oid = am.roleid
WHERE member_role.rolname IN ('anon', 'authenticated', 'service_role')
   OR parent_role.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY member_role.rolname, parent_role.rolname;

-- -----------------------------------------------------------------------------
-- CHECK 12: Default Privileges in public Schema (pg_default_acl)
-- -----------------------------------------------------------------------------
SELECT
  '12_default_privileges' AS check_id,
  'Default privileges applied to newly created objects in public schema (informational — never modify globally)' AS check_name,
  pg_get_userbyid(d.defaclrole) AS defacl_owner,
  COALESCE(n.nspname, '<global>') AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl::TEXT AS default_acl,
  'REVIEW' AS status
FROM pg_default_acl d
LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public' OR d.defaclnamespace = 0
ORDER BY schema_name, defacl_owner, d.defaclobjtype;

-- -----------------------------------------------------------------------------
-- CHECK 13: Existing Registration RPC Inspection (register_graduate_atomic)
--   Informational for the main migration; decisive for optional RPC restoration.
--   DB5-009: Inspects PUBLIC function EXECUTE via aclexplode(COALESCE(proacl,
--   acldefault('f', proowner))) (catches default function ACL granting EXECUTE
--   to PUBLIC when proacl IS NULL) plus has_function_privilege() for actual roles.
-- -----------------------------------------------------------------------------
WITH rpc_rows AS (
  SELECT
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_get_userbyid(p.proowner) AS function_owner,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    pg_get_function_result(p.oid) AS return_type,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config,
    COALESCE(p.proacl, acldefault('f', p.proowner))::TEXT AS effective_function_acl,
    (p.proacl IS NULL) AS uses_default_function_acl,
    EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
      WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
    ) AS public_can_execute,
    EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
      WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE' AND acl.is_grantable = TRUE
    ) AS public_has_grant_option,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
    has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
    has_function_privilege('service_role', p.oid, 'EXECUTE WITH GRANT OPTION') AS service_role_has_grant_option
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'register_graduate_atomic'
)
SELECT
  '13_registration_rpc_status' AS check_id,
  'Presence, signature, security mode, complete ACL, and effective EXECUTE privileges of public.register_graduate_atomic' AS check_name,
  COALESCE(r.schema_name, 'public') AS schema_name,
  COALESCE(r.function_name, 'register_graduate_atomic') AS function_name,
  (r.function_name IS NOT NULL) AS rpc_exists,
  r.function_owner,
  r.identity_args,
  r.return_type,
  r.is_security_definer,
  r.function_config,
  r.uses_default_function_acl,
  r.effective_function_acl,
  r.public_can_execute,
  r.public_has_grant_option,
  r.anon_can_execute,
  r.authenticated_can_execute,
  r.service_role_can_execute,
  r.service_role_has_grant_option,
  CASE
    WHEN r.function_name IS NULL THEN 'REVIEW'
    WHEN r.identity_args <> 'p_user jsonb, p_profile jsonb'
         OR r.return_type <> 'jsonb'
         OR r.is_security_definer IS TRUE THEN 'WARNING'
    WHEN r.public_can_execute OR r.public_has_grant_option
         OR r.anon_can_execute OR r.authenticated_can_execute
         OR NOT r.service_role_can_execute OR r.service_role_has_grant_option THEN 'WARNING'
    ELSE 'PASS'
  END AS status
FROM (SELECT 1) AS anchor
LEFT JOIN rpc_rows r ON TRUE;

-- -----------------------------------------------------------------------------
-- CHECK 14: Proposed Column Naming & Schema Conflict Check (15 Columns, DB5-002)
--   Strict One-Time Migration Policy: ALL 15 columns must report already_exists = FALSE.
-- -----------------------------------------------------------------------------
WITH proposed_cols(column_name, expected_type, expected_not_null, expected_default) AS (
  VALUES
    ('academic_stage',            'text',         FALSE, NULL),
    ('opportunity_preference',    'text',         FALSE, NULL),
    ('expected_graduation_month', 'text',         FALSE, NULL),
    ('cgpa',                      'numeric(5,2)', FALSE, NULL),
    ('cgpa_scale',                'numeric(5,2)', FALSE, NULL),
    ('headline',                  'text',         FALSE, '''''::text'),
    ('current_location',          'text',         FALSE, '''''::text'),
    ('linkedin_url',              'text',         FALSE, '''''::text'),
    ('github_url',                'text',         FALSE, '''''::text'),
    ('other_links',               'jsonb',        TRUE,  '''[]''::jsonb'),
    ('additional_education',      'jsonb',        TRUE,  '''[]''::jsonb'),
    ('work_experiences',          'jsonb',        TRUE,  '''[]''::jsonb'),
    ('projects',                  'jsonb',        TRUE,  '''[]''::jsonb'),
    ('activities_awards',         'jsonb',        TRUE,  '''[]''::jsonb'),
    ('detailed_certifications',   'jsonb',        TRUE,  '''[]''::jsonb')
)
SELECT
  '14_proposed_column_conflicts' AS check_id,
  'Proposed 15 graduate_profiles column conflicts (must all be absent before one-time migration)' AS check_name,
  pc.column_name AS proposed_column,
  pc.expected_type,
  pc.expected_not_null,
  pc.expected_default,
  (a.attnum IS NOT NULL) AS already_exists,
  format_type(a.atttypid, a.atttypmod) AS existing_formatted_type,
  a.attnotnull AS existing_not_null,
  pg_get_expr(ad.adbin, ad.adrelid) AS existing_default,
  a.attgenerated AS existing_generated,
  a.attidentity AS existing_identity,
  CASE WHEN a.attnum IS NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM proposed_cols pc
LEFT JOIN pg_class c
  ON c.relname = 'graduate_profiles'
 AND c.relnamespace = 'public'::regnamespace
LEFT JOIN pg_attribute a
  ON a.attrelid = c.oid
 AND a.attname = pc.column_name
 AND a.attnum > 0
 AND NOT a.attisdropped
LEFT JOIN pg_attrdef ad
  ON ad.adrelid = a.attrelid
 AND ad.adnum = a.attnum
ORDER BY pc.column_name;

-- -----------------------------------------------------------------------------
-- CHECK 15: Proposed Private Table & Unintended Step 4 Table Conflict Check
-- -----------------------------------------------------------------------------
SELECT
  '15_table_conflicts_and_step4_check' AS check_id,
  'Proposed graduate_private_profiles table and Step 4 table absence check' AS check_name,
  target_name AS checked_table_name,
  EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = target_name
  ) AS currently_exists,
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = target_name
    ) THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM unnest(ARRAY[
  'graduate_private_profiles',
  'institutions',
  'account_requests',
  'registration_requests',
  'admin_audit_logs',
  'audit_logs',
  'super_admins',
  'account_approvals',
  'institution_company_partnerships'
]) AS target_name
ORDER BY target_name;

-- -----------------------------------------------------------------------------
-- CHECK 16: Proposed Constraint Naming Conflict Check (DB5-004)
-- -----------------------------------------------------------------------------
WITH proposed_constraints(constraint_name) AS (
  VALUES
    ('chk_gp_academic_stage'),
    ('chk_gp_opportunity_preference'),
    ('chk_gp_expected_graduation_month'),
    ('chk_gp_cgpa_and_scale'),
    ('chk_gp_headline_length'),
    ('chk_gp_current_location_length'),
    ('chk_gp_linkedin_url'),
    ('chk_gp_github_url'),
    ('chk_gp_other_links_array'),
    ('chk_gp_additional_education_array'),
    ('chk_gp_work_experiences_array'),
    ('chk_gp_projects_array'),
    ('chk_gp_activities_awards_array'),
    ('chk_gp_detailed_certifications_array'),
    ('uq_graduate_profiles_id_user_id'),
    ('fk_gpp_graduate_owner'),
    ('fk_gpp_user'),
    ('chk_gpp_professional_references_array'),
    ('chk_gpp_profile_photo_path'),
    ('chk_gpp_resume_preferences_object')
)
SELECT
  '16_proposed_constraint_conflicts' AS check_id,
  'Proposed Step 5B.2 constraint naming conflicts (must all be absent before one-time migration)' AS check_name,
  pc.constraint_name,
  (con.oid IS NOT NULL) AS already_exists,
  t.relname AS existing_table_name,
  pg_get_constraintdef(con.oid) AS existing_definition,
  CASE WHEN con.oid IS NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM proposed_constraints pc
LEFT JOIN pg_constraint con
  ON con.conname = pc.constraint_name
 AND con.connamespace = 'public'::regnamespace
LEFT JOIN pg_class t ON t.oid = con.conrelid
ORDER BY pc.constraint_name;

-- -----------------------------------------------------------------------------
-- CHECK 17: Proposed Index Naming Conflict Check Across ALL Relation Types (DB5-005)
--   Checks ALL pg_class relkinds (tables, indexes, views, sequences, types, etc.)
--   because PostgreSQL shares one relname namespace across all relation kinds.
-- -----------------------------------------------------------------------------
WITH proposed_indexes(index_name) AS (
  VALUES
    ('idx_graduate_profiles_academic_stage'),
    ('idx_graduate_profiles_opportunity_preference'),
    ('uq_graduate_profiles_id_user_id'),
    ('graduate_private_profiles_pkey'),
    ('graduate_private_profiles_user_id_key')
)
SELECT
  '17_proposed_index_conflicts' AS check_id,
  'Proposed Step 5B.2 index naming conflicts across all pg_class relation types (must all be absent)' AS check_name,
  pi.index_name,
  (obj.oid IS NOT NULL) AS already_exists,
  obj.relkind::TEXT AS existing_relkind,
  tbl.relname AS existing_table_name,
  CASE WHEN obj.relkind IN ('i', 'I') THEN pg_get_indexdef(obj.oid) ELSE NULL END AS existing_index_definition,
  CASE WHEN obj.oid IS NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM proposed_indexes pi
LEFT JOIN pg_class obj
  ON obj.relname = pi.index_name
 AND obj.relnamespace = 'public'::regnamespace
LEFT JOIN pg_index i ON i.indexrelid = obj.oid
LEFT JOIN pg_class tbl ON tbl.oid = i.indrelid
ORDER BY pi.index_name;

-- -----------------------------------------------------------------------------
-- CHECK 18: Existing Ownership & Referential Integrity Check
--   Uses literal position() checks (never LIKE '%\%' where '\' is LIKE's escape).
-- -----------------------------------------------------------------------------
WITH integrity AS (
  SELECT
    (SELECT COUNT(*) FROM public.graduate_profiles gp LEFT JOIN public.users u ON u.id = gp.user_id WHERE u.id IS NULL) AS orphaned_graduate_profiles,
    (SELECT COUNT(*) FROM public.graduate_profiles WHERE user_id IS NULL OR id IS NULL) AS null_key_graduate_profiles,
    (SELECT COUNT(*) - COUNT(DISTINCT user_id) FROM public.graduate_profiles) AS duplicate_graduate_user_ids,
    (SELECT COUNT(*) FROM public.graduate_profiles WHERE position('/' IN id) > 0 OR position('\' IN id) > 0 OR position('..' IN id) > 0 OR btrim(id) = '') AS invalid_photo_segment_graduate_ids,
    (SELECT COUNT(*) FROM public.referrals r LEFT JOIN public.graduate_profiles gp ON gp.id = r.graduate_id WHERE gp.id IS NULL) AS orphaned_referrals_graduate,
    (SELECT COUNT(*) FROM public.referrals r LEFT JOIN public.companies c ON c.id = r.company_id WHERE c.id IS NULL) AS orphaned_referrals_company,
    (SELECT COUNT(*) FROM public.users WHERE role NOT IN ('graduate', 'cedec_admin', 'employer')) AS unexpected_role_row_count
)
SELECT
  '18_ownership_and_fk_integrity' AS check_id,
  'Existing ownership, FK integrity, graduate ID safety, and role data integrity' AS check_name,
  i.*,
  CASE
    WHEN i.orphaned_graduate_profiles = 0
     AND i.null_key_graduate_profiles = 0
     AND i.duplicate_graduate_user_ids = 0
     AND i.invalid_photo_segment_graduate_ids = 0
     AND i.orphaned_referrals_graduate = 0
     AND i.orphaned_referrals_company = 0
     AND i.unexpected_role_row_count = 0
      THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM integrity i;

-- -----------------------------------------------------------------------------
-- CHECK 19: Baseline Aggregate Record Counts (No PII)
-- -----------------------------------------------------------------------------
SELECT
  '19_baseline_record_counts' AS check_id,
  'Baseline aggregate row counts (record before migration; compare during low-traffic maintenance window)' AS check_name,
  'PASS' AS status,
  (SELECT COUNT(*) FROM public.users) AS users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'graduate') AS graduate_users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'cedec_admin') AS cedec_users_count,
  (SELECT COUNT(*) FROM public.users WHERE role = 'employer') AS employer_users_count,
  (SELECT COUNT(*) FROM public.companies) AS companies_count,
  (SELECT COUNT(*) FROM public.graduate_profiles) AS graduate_profiles_count,
  (SELECT COUNT(*) FROM public.referrals) AS referrals_count,
  (SELECT COUNT(*) FROM public.employer_demands) AS employer_demands_count;

-- -----------------------------------------------------------------------------
-- CHECK 20: Current Database Size vs Supabase Free-Tier 500 MB Limit
-- -----------------------------------------------------------------------------
WITH db_size AS (
  SELECT
    pg_database_size(current_database()) AS database_bytes,
    pg_size_pretty(pg_database_size(current_database())) AS database_size_pretty,
    ROUND((pg_database_size(current_database())::NUMERIC / (500 * 1024 * 1024)) * 100, 2) AS pct_of_500mb_free_limit
)
SELECT
  '20_database_size_check' AS check_id,
  'Database storage usage vs Supabase Free Plan 500 MB read-only threshold' AS check_name,
  d.database_bytes,
  d.database_size_pretty,
  d.pct_of_500mb_free_limit,
  CASE
    WHEN d.pct_of_500mb_free_limit >= 85 THEN 'FAIL'
    WHEN d.pct_of_500mb_free_limit >= 70 THEN 'WARNING'
    ELSE 'PASS'
  END AS status
FROM db_size d;

COMMIT;
