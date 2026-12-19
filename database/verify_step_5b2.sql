-- =============================================================================
-- SaHARA — Step 5B.3b.1: Read-Only Post-Migration Verification SQL (PG 17.12 Reconciled)
-- =============================================================================
-- Purpose:
--   Independently verify the final PostgreSQL database state after executing
--   `database/migration_5b2_profile_foundation.sql` (Step 5B.3).
--
-- Safety guarantees:
--   - Wrapped in an explicit READ ONLY transaction (`BEGIN TRANSACTION READ ONLY`).
--   - Zero DDL, zero DML, zero temporary tables, zero state modifications.
--   - Returns ONLY schema metadata, privilege metadata, and aggregate counts.
--   - NEVER exposes personal user data, emails, phone numbers, or password hashes.
--   - Clearly distinguishes CRITICAL failures (`severity = 'CRITICAL'`,
--     `status = 'FAIL'`) from non-blocking observations (`severity = 'INFO'`,
--     `status = 'INFO'` or `'REVIEW'`).
--   - Does NOT require the optional `register_graduate_atomic` RPC restoration
--     to have already occurred; reports its presence/absence separately as INFO.
-- =============================================================================

BEGIN TRANSACTION READ ONLY;

-- -----------------------------------------------------------------------------
-- VERIFY 01 (CRITICAL): Exact 15 New Columns on public.graduate_profiles (DB5-002)
-- -----------------------------------------------------------------------------
WITH expected_gp_cols(column_name, expected_type, expected_not_null, expected_default) AS (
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
),
observed AS (
  SELECT
    e.*,
    a.attnum,
    format_type(a.atttypid, a.atttypmod) AS actual_type,
    a.atttypmod AS actual_typmod,
    a.attnotnull AS actual_not_null,
    a.attgenerated AS actual_generated,
    a.attidentity AS actual_identity,
    CASE
      WHEN pg_get_expr(ad.adbin, ad.adrelid) IS NULL
           OR btrim(pg_get_expr(ad.adbin, ad.adrelid)) ~* '^NULL(::[a-z0-9_ (),]+)?$' THEN NULL
      ELSE btrim(pg_get_expr(ad.adbin, ad.adrelid))
    END AS actual_default
  FROM expected_gp_cols e
  LEFT JOIN pg_class c
    ON c.relname = 'graduate_profiles'
   AND c.relnamespace = 'public'::regnamespace
  LEFT JOIN pg_attribute a
    ON a.attrelid = c.oid
   AND a.attname = e.column_name
   AND a.attnum > 0
   AND NOT a.attisdropped
  LEFT JOIN pg_attrdef ad
    ON ad.adrelid = a.attrelid
   AND ad.adnum = a.attnum
)
SELECT
  '01_verify_graduate_profiles_columns' AS check_id,
  'CRITICAL' AS severity,
  o.column_name,
  o.expected_type,
  o.actual_type,
  o.actual_typmod,
  o.expected_not_null,
  o.actual_not_null,
  o.expected_default,
  o.actual_default,
  o.actual_generated,
  o.actual_identity,
  CASE
    WHEN o.attnum IS NOT NULL
     AND o.actual_type = o.expected_type
     AND o.actual_not_null = o.expected_not_null
     AND o.actual_default IS NOT DISTINCT FROM o.expected_default
     AND o.actual_generated = ''::pg_catalog."char"
     AND o.actual_identity = ''::pg_catalog."char"
      THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM observed o
ORDER BY o.column_name;

-- -----------------------------------------------------------------------------
-- VERIFY 02 (CRITICAL): Exact 6 Columns & No Drift on public.graduate_private_profiles (DB5-003)
-- -----------------------------------------------------------------------------
WITH expected_priv_cols(column_name, expected_type, expected_not_null, expected_default) AS (
  VALUES
    ('graduate_id',             'text',                     TRUE,  NULL),
    ('user_id',                 'text',                     TRUE,  NULL),
    ('professional_references', 'jsonb',                    TRUE,  '''[]''::jsonb'),
    ('profile_photo_path',      'text',                     FALSE, NULL),
    ('resume_preferences',      'jsonb',                    TRUE,  '''{}''::jsonb'),
    ('updated_at',              'timestamp with time zone', TRUE,  'now()')
),
actual_priv_cols AS (
  SELECT
    a.attname AS column_name,
    format_type(a.atttypid, a.atttypmod) AS actual_type,
    a.attnotnull AS actual_not_null,
    a.attgenerated AS actual_generated,
    a.attidentity AS actual_identity,
    CASE
      WHEN pg_get_expr(ad.adbin, ad.adrelid) IS NULL
           OR btrim(pg_get_expr(ad.adbin, ad.adrelid)) ~* '^NULL(::[a-z0-9_ (),]+)?$' THEN NULL
      ELSE btrim(pg_get_expr(ad.adbin, ad.adrelid))
    END AS actual_default
  FROM pg_class c
  JOIN pg_attribute a ON a.attrelid = c.oid
  LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
  WHERE c.relnamespace = 'public'::regnamespace
    AND c.relname = 'graduate_private_profiles'
    AND a.attnum > 0
    AND NOT a.attisdropped
)
SELECT
  '02_verify_private_table_columns' AS check_id,
  'CRITICAL' AS severity,
  COALESCE(e.column_name, a.column_name) AS column_name,
  e.expected_type,
  a.actual_type,
  e.expected_not_null,
  a.actual_not_null,
  e.expected_default,
  a.actual_default,
  a.actual_generated,
  a.actual_identity,
  CASE
    WHEN e.column_name IS NULL OR a.column_name IS NULL THEN 'FAIL'
    WHEN a.actual_type <> e.expected_type THEN 'FAIL'
    WHEN a.actual_not_null IS DISTINCT FROM e.expected_not_null THEN 'FAIL'
    WHEN a.actual_generated IS DISTINCT FROM ''::pg_catalog."char" OR a.actual_identity IS DISTINCT FROM ''::pg_catalog."char" THEN 'FAIL'
    WHEN e.expected_default = 'now()' AND lower(COALESCE(a.actual_default, '')) NOT IN ('now()', 'current_timestamp') THEN 'FAIL'
    WHEN e.expected_default IS DISTINCT FROM 'now()' AND a.actual_default IS DISTINCT FROM e.expected_default THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM expected_priv_cols e
FULL OUTER JOIN actual_priv_cols a ON a.column_name = e.column_name
ORDER BY column_name;

-- -----------------------------------------------------------------------------
-- VERIFY 03 (CRITICAL): All 22 Step 5B.2 Constraints (Type, Columns, FK Actions,
--   Deferrability, Owner-Bound Photo Path Check, and convalidated = TRUE) (DB5-003/004/007)
-- -----------------------------------------------------------------------------
WITH expected_constraints(
  table_name,
  constraint_name,
  expected_contype,
  expected_cols,
  expected_ref_table,
  expected_ref_cols,
  expected_del_action
) AS (
  VALUES
    ('graduate_profiles',         'chk_gp_academic_stage',                 'c', ARRAY['academic_stage'],               NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_opportunity_preference',         'c', ARRAY['opportunity_preference'],       NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_expected_graduation_month',      'c', ARRAY['expected_graduation_month'],    NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_cgpa_and_scale',                 'c', ARRAY['cgpa', 'cgpa_scale'],           NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_headline_length',                'c', ARRAY['headline'],                     NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_current_location_length',        'c', ARRAY['current_location'],             NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_linkedin_url',                   'c', ARRAY['linkedin_url'],                 NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_github_url',                     'c', ARRAY['github_url'],                   NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_other_links_array',              'c', ARRAY['other_links'],                  NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_additional_education_array',     'c', ARRAY['additional_education'],         NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_work_experiences_array',         'c', ARRAY['work_experiences'],             NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_projects_array',                 'c', ARRAY['projects'],                     NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_activities_awards_array',        'c', ARRAY['activities_awards'],            NULL,                NULL,                   NULL),
    ('graduate_profiles',         'chk_gp_detailed_certifications_array',  'c', ARRAY['detailed_certifications'],      NULL,                NULL,                   NULL),
    ('graduate_profiles',         'uq_graduate_profiles_id_user_id',       'u', ARRAY['id', 'user_id'],                NULL,                NULL,                   NULL),
    ('graduate_private_profiles', 'graduate_private_profiles_pkey',        'p', ARRAY['graduate_id'],                  NULL,                NULL,                   NULL),
    ('graduate_private_profiles', 'graduate_private_profiles_user_id_key', 'u', ARRAY['user_id'],                      NULL,                NULL,                   NULL),
    ('graduate_private_profiles', 'fk_gpp_graduate_owner',                 'f', ARRAY['graduate_id', 'user_id'],       'graduate_profiles', ARRAY['id', 'user_id'], 'c'),
    ('graduate_private_profiles', 'fk_gpp_user',                           'f', ARRAY['user_id'],                      'users',             ARRAY['id'],            'c'),
    ('graduate_private_profiles', 'chk_gpp_professional_references_array', 'c', ARRAY['professional_references'],      NULL,                NULL,                   NULL),
    ('graduate_private_profiles', 'chk_gpp_profile_photo_path',            'c', ARRAY['graduate_id', 'profile_photo_path'], NULL,           NULL,                   NULL),
    ('graduate_private_profiles', 'chk_gpp_resume_preferences_object',     'c', ARRAY['resume_preferences'],           NULL,                NULL,                   NULL)
)
SELECT
  '03_verify_constraints_exact' AS check_id,
  'CRITICAL' AS severity,
  e.table_name,
  e.constraint_name,
  e.expected_contype,
  con.contype::TEXT AS actual_contype,
  COALESCE(con.convalidated, FALSE) AS is_validated,
  con.condeferrable AS is_deferrable,
  actual_cols.cols AS actual_columns,
  ref_tbl.relname AS actual_ref_table,
  actual_ref_cols.ref_cols AS actual_ref_columns,
  con.confdeltype::TEXT AS actual_fk_on_delete,
  pg_get_constraintdef(con.oid) AS definition,
  CASE
    WHEN con.oid IS NULL THEN 'FAIL'
    WHEN con.contype::TEXT <> e.expected_contype THEN 'FAIL'
    WHEN con.convalidated IS DISTINCT FROM TRUE THEN 'FAIL'
    WHEN con.condeferrable IS DISTINCT FROM FALSE OR con.condeferred IS DISTINCT FROM FALSE THEN 'FAIL'
    WHEN actual_cols.cols IS DISTINCT FROM e.expected_cols THEN 'FAIL'
    WHEN e.expected_ref_table IS NOT NULL AND ref_tbl.relname IS DISTINCT FROM e.expected_ref_table THEN 'FAIL'
    WHEN e.expected_ref_cols IS NOT NULL AND actual_ref_cols.ref_cols IS DISTINCT FROM e.expected_ref_cols THEN 'FAIL'
    WHEN e.expected_del_action IS NOT NULL AND con.confdeltype::TEXT IS DISTINCT FROM e.expected_del_action THEN 'FAIL'
    WHEN e.constraint_name = 'chk_gpp_profile_photo_path'
         AND pg_get_constraintdef(con.oid) NOT LIKE '%split_part(profile_photo_path%' THEN 'FAIL'
    WHEN e.constraint_name LIKE 'chk_%_array'
         AND pg_get_constraintdef(con.oid) NOT LIKE '%CASE%' THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM expected_constraints e
LEFT JOIN pg_class t
  ON t.relname = e.table_name
 AND t.relnamespace = 'public'::regnamespace
LEFT JOIN pg_constraint con
  ON con.conrelid = t.oid
 AND con.conname = e.constraint_name
LEFT JOIN pg_class ref_tbl ON ref_tbl.oid = con.confrelid
LEFT JOIN LATERAL (
  SELECT
    CASE
      WHEN con.contype = 'c' THEN (
        SELECT ARRAY_AGG(a.attname::TEXT ORDER BY a.attname::TEXT)
        FROM unnest(con.conkey) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
      )
      ELSE (
        SELECT ARRAY_AGG(a.attname::TEXT ORDER BY ord)
        FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
      )
    END AS cols
) AS actual_cols ON con.oid IS NOT NULL
LEFT JOIN LATERAL (
  SELECT ARRAY_AGG(a.attname::TEXT ORDER BY ord) AS ref_cols
  FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
  JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum
) AS actual_ref_cols ON con.contype = 'f'
ORDER BY e.table_name, e.constraint_name;

-- -----------------------------------------------------------------------------
-- VERIFY 04 (CRITICAL): All 5 Step 5B.2 Indexes (Table, btree, Uniqueness,
--   Ordered Columns, Opclass, Partial Predicate, indisvalid, indisready) (DB5-005)
-- -----------------------------------------------------------------------------
WITH expected_indexes(
  index_name,
  expected_table,
  expected_unique,
  expected_cols,
  expected_opclasses,
  expected_pred
) AS (
  VALUES
    ('idx_graduate_profiles_academic_stage',         'graduate_profiles',         FALSE, ARRAY['academic_stage'],         ARRAY['text_ops'],             'academic_stage IS NOT NULL'),
    ('idx_graduate_profiles_opportunity_preference', 'graduate_profiles',         FALSE, ARRAY['opportunity_preference'], ARRAY['text_ops'],             'opportunity_preference IS NOT NULL'),
    ('uq_graduate_profiles_id_user_id',              'graduate_profiles',         TRUE,  ARRAY['id', 'user_id'],          ARRAY['text_ops', 'text_ops'], NULL),
    ('graduate_private_profiles_pkey',               'graduate_private_profiles', TRUE,  ARRAY['graduate_id'],            ARRAY['text_ops'],             NULL),
    ('graduate_private_profiles_user_id_key',        'graduate_private_profiles', TRUE,  ARRAY['user_id'],                ARRAY['text_ops'],             NULL)
)
SELECT
  '04_verify_indexes_exact' AS check_id,
  'CRITICAL' AS severity,
  e.index_name,
  tbl.relname AS actual_table,
  am.amname AS access_method,
  i.indisunique AS is_unique,
  i.indisvalid AS is_valid,
  i.indisready AS is_ready,
  idx_cols.cols AS actual_columns,
  idx_opclasses.opclasses AS actual_opclasses,
  pg_get_expr(i.indpred, i.indrelid) AS actual_predicate,
  pg_get_indexdef(i.indexrelid) AS index_definition,
  CASE
    WHEN idx.oid IS NULL THEN 'FAIL'
    WHEN tbl.relname IS DISTINCT FROM e.expected_table THEN 'FAIL'
    WHEN am.amname IS DISTINCT FROM 'btree' THEN 'FAIL'
    WHEN i.indisunique IS DISTINCT FROM e.expected_unique THEN 'FAIL'
    WHEN i.indisvalid IS DISTINCT FROM TRUE OR i.indisready IS DISTINCT FROM TRUE THEN 'FAIL'
    WHEN i.indnatts IS DISTINCT FROM i.indnkeyatts OR i.indexprs IS NOT NULL THEN 'FAIL'
    WHEN idx_cols.all_plain_cols IS DISTINCT FROM TRUE OR idx_cols.cols IS DISTINCT FROM e.expected_cols THEN 'FAIL'
    WHEN idx_opclasses.opclasses IS DISTINCT FROM e.expected_opclasses THEN 'FAIL'
    WHEN e.expected_pred IS NULL AND i.indpred IS NOT NULL THEN 'FAIL'
    WHEN e.expected_pred IS NOT NULL
         AND regexp_replace(btrim(COALESCE(pg_get_expr(i.indpred, i.indrelid), ''), '() '), '[[:space:]]+', ' ', 'g')
             IS DISTINCT FROM e.expected_pred THEN 'FAIL'
    ELSE 'PASS'
  END AS status
FROM expected_indexes e
LEFT JOIN pg_class idx
  ON idx.relname = e.index_name
 AND idx.relnamespace = 'public'::regnamespace
 AND idx.relkind = 'i'
LEFT JOIN pg_index i ON i.indexrelid = idx.oid
LEFT JOIN pg_class tbl ON tbl.oid = i.indrelid
LEFT JOIN pg_am am ON am.oid = idx.relam
LEFT JOIN LATERAL (
  SELECT
    ARRAY_AGG(a.attname::TEXT ORDER BY ord) AS cols,
    BOOL_AND(k.attnum > 0) AS all_plain_cols
  FROM unnest(i.indkey::SMALLINT[]) WITH ORDINALITY AS k(attnum, ord)
  LEFT JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
) AS idx_cols ON i.indexrelid IS NOT NULL
LEFT JOIN LATERAL (
  SELECT ARRAY_AGG(opc.opcname::TEXT ORDER BY ord) AS opclasses
  FROM unnest(i.indclass::OID[]) WITH ORDINALITY AS c(opcoid, ord)
  LEFT JOIN pg_opclass opc ON opc.oid = c.opcoid
) AS idx_opclasses ON i.indexrelid IS NOT NULL
ORDER BY e.expected_table, e.index_name;

-- -----------------------------------------------------------------------------
-- VERIFY 05 (CRITICAL): Private Table Ownership, RLS, Zero Policies, Triggers & Rules (DB5-003)
-- -----------------------------------------------------------------------------
SELECT
  '05_verify_rls_policies_triggers_rules' AS check_id,
  CASE WHEN c.relname = 'graduate_private_profiles' THEN 'CRITICAL' ELSE 'INFO' END AS severity,
  c.relname AS table_name,
  pg_get_userbyid(c.relowner) AS table_owner,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (SELECT COUNT(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS rls_policy_count,
  (SELECT COUNT(*) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND NOT tg.tgisinternal) AS custom_trigger_count,
  (SELECT COUNT(*) FROM pg_rewrite rw WHERE rw.ev_class = c.oid AND rw.rulename <> '_RETURN') AS custom_rule_count,
  CASE
    WHEN c.relrowsecurity IS DISTINCT FROM TRUE THEN 'FAIL'
    WHEN (SELECT COUNT(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) <> 0 THEN 'FAIL'
    WHEN c.relname = 'graduate_private_profiles'
         AND (
           (SELECT COUNT(*) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND NOT tg.tgisinternal) <> 0
           OR (SELECT COUNT(*) FROM pg_rewrite rw WHERE rw.ev_class = c.oid AND rw.rulename <> '_RETURN') <> 0
         ) THEN 'FAIL'
    ELSE 'PASS'
  END AS status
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

-- -----------------------------------------------------------------------------
-- VERIFY 06 (CRITICAL): Complete Effective & Grant-Option Privilege Matrix on
--   public.graduate_private_profiles (PUBLIC via ACL OID 0, anon, authenticated,
--   service_role via has_table_privilege) (DB5-006 / DB5-009)
-- -----------------------------------------------------------------------------
WITH target_table AS (
  SELECT
    c.oid AS table_oid,
    c.relacl,
    c.relowner
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'graduate_private_profiles'
    AND c.relkind = 'r'
),
target_roles(role_name) AS (
  VALUES ('PUBLIC'), ('anon'), ('authenticated'), ('service_role')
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
    r.role_name,
    p.priv AS privilege_type,
    (r.role_name = 'service_role' AND p.priv IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) AS expected_has_privilege,
    CASE
      WHEN t.table_oid IS NULL THEN NULL
      WHEN r.role_name = 'PUBLIC' THEN EXISTS (
        SELECT 1
        FROM aclexplode(COALESCE(t.relacl, acldefault('r', t.relowner))) AS acl
        WHERE acl.grantee = 0
          AND acl.privilege_type = p.priv
      )
      ELSE has_table_privilege(r.role_name, t.table_oid, p.priv)
    END AS actual_has_privilege,
    CASE
      WHEN t.table_oid IS NULL THEN NULL
      WHEN r.role_name = 'PUBLIC' THEN EXISTS (
        SELECT 1
        FROM aclexplode(COALESCE(t.relacl, acldefault('r', t.relowner))) AS acl
        WHERE acl.grantee = 0
          AND acl.privilege_type = p.priv
          AND acl.is_grantable = TRUE
      )
      ELSE has_table_privilege(r.role_name, t.table_oid, p.priv || ' WITH GRANT OPTION')
    END AS actual_has_grant_option
  FROM target_roles r
  CROSS JOIN priv_list p
  LEFT JOIN target_table t ON TRUE
)
SELECT
  '06_verify_private_table_privileges' AS check_id,
  'CRITICAL' AS severity,
  e.role_name,
  e.privilege_type,
  e.expected_has_privilege,
  e.actual_has_privilege,
  e.actual_has_grant_option,
  CASE
    WHEN e.actual_has_privilege IS NOT NULL
     AND e.actual_has_privilege = e.expected_has_privilege
     AND e.actual_has_grant_option = FALSE
      THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM evaluated e
ORDER BY e.role_name, e.privilege_type;

-- -----------------------------------------------------------------------------
-- VERIFY 07 (CRITICAL): Zero Column-Level Grants on public.graduate_private_profiles (DB5-006)
-- -----------------------------------------------------------------------------
WITH col_grants AS (
  SELECT
    a.attname AS column_name,
    CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(acl.grantee) END AS grantee,
    acl.privilege_type,
    acl.is_grantable
  FROM pg_class c
  JOIN pg_attribute a ON a.attrelid = c.oid
  CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
  WHERE c.relnamespace = 'public'::regnamespace
    AND c.relname = 'graduate_private_profiles'
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attacl IS NOT NULL
    AND (acl.grantee = 0 OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role'))
)
SELECT
  '07_verify_private_column_grants' AS check_id,
  'CRITICAL' AS severity,
  (SELECT COUNT(*) FROM col_grants) AS unexpected_column_grant_count,
  CASE WHEN (SELECT COUNT(*) FROM col_grants) = 0 THEN 'PASS' ELSE 'FAIL' END AS status;

-- -----------------------------------------------------------------------------
-- VERIFY 08 (CRITICAL): Exact public.users.role Constraint & Stored Roles Unchanged
--   (DB5-001 / DB5-010: PostgreSQL ARE non-identifier lookahead for ::text casts)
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
  WHERE n.nspname = 'public' AND c.relname = 'users' AND a.attname = 'role'
    AND a.attnum > 0 AND NOT a.attisdropped
),
role_checks AS (
  SELECT
    con.conname,
    con.convalidated,
    con.conkey,
    pg_get_constraintdef(con.oid) AS raw_def,
    btrim(
      regexp_replace(
        regexp_replace(
          regexp_replace(pg_get_constraintdef(con.oid), '^CHECK[[:space:]]+', '', 'i'),
          '::text(?![A-Za-z0-9_])', '', 'gi'
        ),
        '[[:space:]]+', ' ', 'g'
      )
    ) AS norm_def
  FROM pg_constraint con
  JOIN role_col rc ON rc.table_oid = con.conrelid
  WHERE con.contype = 'c' AND rc.role_attnum = ANY(con.conkey)
),
parsed AS (
  SELECT
    rck.*,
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
    ) AS distinct_roles
  FROM role_checks rck
)
SELECT
  '08_verify_exact_users_role_constraint' AS check_id,
  'CRITICAL' AS severity,
  rc.formatted_type,
  rc.is_not_null,
  rc.generated_kind,
  rc.identity_kind,
  (SELECT COUNT(*) FROM parsed) AS role_constraint_count,
  p.conname AS constraint_name,
  p.convalidated AS is_validated,
  p.raw_def AS constraint_definition,
  p.norm_def AS normalized_definition,
  p.distinct_roles AS permitted_roles,
  (SELECT COUNT(*) FROM public.users WHERE role NOT IN ('graduate', 'cedec_admin', 'employer')) AS invalid_role_rows,
  CASE
    WHEN rc.formatted_type = 'text'
     AND rc.is_not_null = TRUE
     AND rc.generated_kind = ''::pg_catalog."char"
     AND rc.identity_kind = ''::pg_catalog."char"
     AND (SELECT COUNT(*) FROM parsed) = 1
     AND p.convalidated = TRUE
     AND array_length(p.conkey, 1) = 1
     AND p.matches_canonical_form = TRUE
     AND p.sorted_literals = ARRAY['cedec_admin', 'employer', 'graduate']
     AND p.distinct_roles = ARRAY['cedec_admin', 'employer', 'graduate']
     AND (SELECT COUNT(*) FROM public.users WHERE role NOT IN ('graduate', 'cedec_admin', 'employer')) = 0
      THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM role_col rc
LEFT JOIN parsed p ON TRUE;

-- -----------------------------------------------------------------------------
-- VERIFY 09 (CRITICAL): Record Preservation & Zero Auto-Classification / Auto-Private Rows
--   Compare baseline table counts with Preflight Check 19 (note: outside a write-
--   frozen maintenance window, legitimate concurrent registrations may increase counts).
-- -----------------------------------------------------------------------------
WITH counts AS (
  SELECT
    (SELECT COUNT(*) FROM public.users) AS users_count,
    (SELECT COUNT(*) FROM public.companies) AS companies_count,
    (SELECT COUNT(*) FROM public.graduate_profiles) AS graduate_profiles_count,
    (SELECT COUNT(*) FROM public.referrals) AS referrals_count,
    (SELECT COUNT(*) FROM public.employer_demands) AS employer_demands_count,
    (SELECT COUNT(*) FROM public.graduate_private_profiles) AS graduate_private_profiles_count,
    (SELECT COUNT(*) FROM public.graduate_profiles WHERE academic_stage IS NOT NULL) AS auto_classified_stage_count,
    (SELECT COUNT(*) FROM public.graduate_profiles WHERE opportunity_preference IS NOT NULL) AS auto_classified_opp_count
)
SELECT
  '09_verify_record_preservation_and_no_backfill' AS check_id,
  'CRITICAL' AS severity,
  c.*,
  CASE
    WHEN c.graduate_private_profiles_count = 0
     AND c.auto_classified_stage_count = 0
     AND c.auto_classified_opp_count = 0
      THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM counts c;

-- -----------------------------------------------------------------------------
-- VERIFY 10 (CRITICAL): Absence of All 8 Unintended Step 4 Objects & Schema Drift
-- -----------------------------------------------------------------------------
WITH step4_check AS (
  SELECT
    s4_table,
    EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = s4_table
    ) AS exists_in_public
  FROM unnest(ARRAY[
    'institutions',
    'account_requests',
    'registration_requests',
    'admin_audit_logs',
    'audit_logs',
    'super_admins',
    'account_approvals',
    'institution_company_partnerships'
  ]) AS s4_table
)
SELECT
  '10_verify_no_step4_objects' AS check_id,
  'CRITICAL' AS severity,
  s4_table AS checked_object,
  exists_in_public,
  CASE WHEN exists_in_public THEN 'FAIL' ELSE 'PASS' END AS status
FROM step4_check
ORDER BY s4_table;

-- -----------------------------------------------------------------------------
-- VERIFY 11 (INFO — Non-Blocking): Optional Registration RPC Presence & Complete
--   Function ACL Inspection (PUBLIC via aclexplode/acldefault OID 0, actual roles
--   via has_function_privilege) (DB5-009)
--   Absence of `register_graduate_atomic` is NOT a failure of the Step 5B.2
--   profile foundation migration; it is reported separately for owner decision on
--   `database/remediation_step_5b2_register_rpc.sql`.
-- -----------------------------------------------------------------------------
WITH rpc_rows AS (
  SELECT
    p.proname AS function_name,
    pg_get_userbyid(p.proowner) AS function_owner,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    pg_get_function_result(p.oid) AS return_type,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config,
    (p.proacl IS NULL) AS uses_default_function_acl,
    COALESCE(p.proacl, acldefault('f', p.proowner))::TEXT AS effective_function_acl,
    EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
      WHERE acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
    ) AS public_can_execute,
    EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
      WHERE acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
        AND acl.is_grantable = TRUE
    ) AS public_has_grant_option,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
    has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
    has_function_privilege('service_role', p.oid, 'EXECUTE WITH GRANT OPTION') AS service_role_has_grant_option
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'register_graduate_atomic'
)
SELECT
  '11_info_registration_rpc_status' AS check_id,
  'INFO' AS severity,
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
    WHEN r.function_name IS NULL THEN 'INFO'
    WHEN r.identity_args = 'p_user jsonb, p_profile jsonb'
     AND r.return_type = 'jsonb'
     AND r.is_security_definer = FALSE
     AND r.function_config IS NOT NULL
     AND 'search_path=public' = ANY(r.function_config)
     AND r.public_can_execute = FALSE
     AND r.public_has_grant_option = FALSE
     AND r.anon_can_execute = FALSE
     AND r.authenticated_can_execute = FALSE
     AND r.service_role_can_execute = TRUE
     AND r.service_role_has_grant_option = FALSE
      THEN 'PASS'
    ELSE 'REVIEW'
  END AS status
FROM (SELECT 1) AS anchor
LEFT JOIN rpc_rows r ON TRUE;

-- -----------------------------------------------------------------------------
-- VERIFY 12 (INFO — Non-Blocking): Unexpected Public Tables (Schema Drift Review)
-- -----------------------------------------------------------------------------
SELECT
  '12_info_public_table_inventory' AS check_id,
  'INFO' AS severity,
  c.relname AS table_name,
  CASE
    WHEN c.relname IN (
      'users', 'companies', 'graduate_profiles', 'referrals',
      'employer_demands', 'graduate_private_profiles'
    ) THEN 'PASS'
    ELSE 'REVIEW'
  END AS status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
ORDER BY c.relname;

COMMIT;
