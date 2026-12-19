-- =============================================================================
-- SaHARA — Step 5B.3f.1: Additive Profile & Private Resume Foundation Migration
-- =============================================================================
-- STATUS: PREPARATION ONLY — DO NOT EXECUTE WITHOUT:
--   1. Running `database/preflight_step_5b2.sql` (read-only) and confirming PASS.
--   2. Taking and verifying a manual logical backup (pg_dump) on Free-tier Supabase.
--   3. Scheduling a brief low-traffic maintenance window (prevents concurrent write
--      lock contention and enables exact pre/post row-count verification).
--   4. Obtaining explicit project owner approval for Step 5B.3 execution.
--
-- REPEATED-EXECUTION POLICY (DB5-008):
--   **STRICT ONE-TIME MIGRATION**
--   This migration refuses repeated or partial-state execution. If ANY proposed
--   Step 5B.2 column, table, constraint, or index name already exists in `public`,
--   Section 1 aborts immediately with a diagnostic error and rolls back cleanly.
--   This guarantees an incompatible pre-existing column, constraint, table, or
--   index can NEVER be silently accepted via `IF NOT EXISTS`.
--   To inspect an already-migrated database, run `database/verify_step_5b2.sql`.
--
-- Scope (strictly additive & backward-compatible):
--   1. Validates all strict preconditions before applying any DDL (DB5-001..005).
--   2. Adds 15 optional/defaulted extended profile columns to `public.graduate_profiles`.
--   3. Adds NULL-safe, evaluation-order-safe CHECK constraints and composite
--      uniqueness `uq_graduate_profiles_id_user_id` on `(id, user_id)`.
--   4. Adds two justified partial btree indexes on `academic_stage` and
--      `opportunity_preference`.
--   5. Creates dedicated owner-scoped table `public.graduate_private_profiles`
--      with owner-bound `profile_photo_path` CHECK (DB5-007, direct equality
--      comparison against `graduate_id`, zero regex interpolation), composite
--      ownership FK to `public.graduate_profiles(id, user_id)`, FK to
--      `public.users(id)`, RLS enabled, zero RLS policies, and least-privilege
--      backend CRUD grants for `service_role` only.
--   6. Runs comprehensive pre-COMMIT catalog & privilege assertions (DB5-001..007).
--
-- Explicit non-scope (untouched by this migration):
--   - Does NOT backfill, classify, rename, or delete any existing rows or columns.
--   - Does NOT alter `public.users.role` or introduce any Step 4 roles/tables.
--   - Does NOT modify privileges on the 5 existing application tables (see
--     separate optional `database/remediation_step_5b2_existing_table_privileges.sql`).
--   - Does NOT create or overwrite `register_graduate_atomic` (see separate
--     optional `database/remediation_step_5b2_register_rpc.sql`).
--   - Does NOT modify Supabase-managed role memberships or project-wide
--     `ALTER DEFAULT PRIVILEGES`.
--   - Does NOT create Supabase Storage buckets or policies (deferred to Step 5F).
--
-- Note on Row Level Security & Ownership (DB5-003):
--   Enabling RLS on `public.graduate_private_profiles` blocks direct `anon` and
--   `authenticated` PostgREST access, but RLS ALONE does NOT enforce SaHARA
--   application-user ownership because the Express backend connects with
--   `service_role` (which bypasses RLS). Future Step 5C/5F API endpoints MUST
--   enforce authenticated session ownership (`existing.user_id === session.sub`).
-- =============================================================================

BEGIN;

-- Bound DDL lock waiting and statement execution time to prevent production lock pile-ups.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public;

-- -----------------------------------------------------------------------------
-- SECTION 1: STRICT PRECONDITION CHECKS (Fail fast on any drift or re-run)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_missing_tables TEXT[];
  v_step4_tables TEXT[];
  v_bad_keys TEXT[];
  v_role_attnum SMALLINT;
  v_role_type TEXT;
  v_role_not_null BOOLEAN;
  v_role_gen pg_catalog."char";
  v_role_ident pg_catalog."char";
  v_role_con_count INTEGER;
  v_role_con_name TEXT;
  v_role_con_validated BOOLEAN;
  v_role_con_key SMALLINT[];
  v_role_raw_def TEXT;
  v_role_norm_def TEXT;
  v_role_literals TEXT[];
  v_role_distinct TEXT[];
  v_existing_cols TEXT[];
  v_existing_constraints TEXT[];
  v_existing_indexes TEXT[];
  v_bad_ownership_count BIGINT;
BEGIN
  -- 1a. Verify all 5 core baseline tables exist in public schema
  SELECT ARRAY(
    SELECT req_tbl
    FROM unnest(ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']) AS req_tbl
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = req_tbl
        AND c.relkind IN ('r', 'p')
    )
  ) INTO v_missing_tables;

  IF array_length(v_missing_tables, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted: missing required baseline tables in public schema: %',
      array_to_string(v_missing_tables, ', ');
  END IF;

  -- 1b. Verify no unintended Step 4 objects exist in public schema
  SELECT ARRAY(
    SELECT s4_tbl
    FROM unnest(ARRAY[
      'institutions',
      'account_requests',
      'registration_requests',
      'admin_audit_logs',
      'audit_logs',
      'super_admins',
      'account_approvals',
      'institution_company_partnerships'
    ]) AS s4_tbl
    WHERE EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = s4_tbl
    )
  ) INTO v_step4_tables;

  IF array_length(v_step4_tables, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted: unexpected Step 4 object(s) detected: %',
      array_to_string(v_step4_tables, ', ');
  END IF;

  -- 1c. Verify baseline key columns (`users.id`, `graduate_profiles.id`, `graduate_profiles.user_id`)
  --     are exact `text NOT NULL`, non-generated, non-identity.
  SELECT ARRAY(
    SELECT format('%s.%s (actual=%s, notnull=%s, gen=%s, ident=%s)',
      ek.tbl, ek.col,
      COALESCE(format_type(a.atttypid, a.atttypmod), 'MISSING'),
      COALESCE(a.attnotnull::TEXT, 'MISSING'),
      CASE WHEN a.attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(a.attgenerated::TEXT, ''), 'none') END,
      CASE WHEN a.attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(a.attidentity::TEXT, ''), 'none') END
    )
    FROM (
      VALUES
        ('users', 'id'),
        ('graduate_profiles', 'id'),
        ('graduate_profiles', 'user_id')
    ) AS ek(tbl, col)
    LEFT JOIN pg_class c ON c.relname = ek.tbl AND c.relnamespace = 'public'::regnamespace
    LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = ek.col AND a.attnum > 0 AND NOT a.attisdropped
    WHERE a.attnum IS NULL
       OR format_type(a.atttypid, a.atttypmod) IS DISTINCT FROM 'text'
       OR a.attnotnull IS DISTINCT FROM TRUE
       OR a.attgenerated IS DISTINCT FROM ''::pg_catalog."char"
       OR a.attidentity IS DISTINCT FROM ''::pg_catalog."char"
  ) INTO v_bad_keys;

  IF array_length(v_bad_keys, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted: incompatible baseline key column(s): %',
      array_to_string(v_bad_keys, '; ');
  END IF;

  -- 1d. DB5-001: Exact `public.users.role` column & CHECK constraint verification
  --     Must permit EXACTLY {'cedec_admin', 'employer', 'graduate'}, NOT NULL, validated.
  SELECT
    a.attnum,
    format_type(a.atttypid, a.atttypmod),
    a.attnotnull,
    a.attgenerated,
    a.attidentity
  INTO v_role_attnum, v_role_type, v_role_not_null, v_role_gen, v_role_ident
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE n.nspname = 'public'
    AND c.relname = 'users'
    AND a.attname = 'role'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_role_attnum IS NULL
     OR v_role_type IS DISTINCT FROM 'text'
     OR v_role_not_null IS DISTINCT FROM TRUE
     OR v_role_gen IS DISTINCT FROM ''::pg_catalog."char"
     OR v_role_ident IS DISTINCT FROM ''::pg_catalog."char"
  THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): public.users.role column definition is incompatible (type=%, not_null=%, gen=%, ident=%).',
      COALESCE(v_role_type, 'MISSING'), COALESCE(v_role_not_null::TEXT, 'MISSING'),
      CASE WHEN v_role_attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(v_role_gen::TEXT, ''), 'none') END,
      CASE WHEN v_role_attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(v_role_ident::TEXT, ''), 'none') END;
  END IF;

  SELECT COUNT(*) INTO v_role_con_count
  FROM pg_constraint con
  WHERE con.conrelid = 'public.users'::regclass
    AND con.contype = 'c'
    AND v_role_attnum = ANY(con.conkey);

  IF v_role_con_count <> 1 THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): expected exactly 1 CHECK constraint referencing public.users.role, found %.',
      v_role_con_count;
  END IF;

  SELECT con.conname, con.convalidated, con.conkey, pg_get_constraintdef(con.oid)
  INTO v_role_con_name, v_role_con_validated, v_role_con_key, v_role_raw_def
  FROM pg_constraint con
  WHERE con.conrelid = 'public.users'::regclass
    AND con.contype = 'c'
    AND v_role_attnum = ANY(con.conkey);

  IF v_role_con_validated IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): users.role CHECK constraint "%" is not validated (convalidated=FALSE).',
      v_role_con_name;
  END IF;

  IF array_length(v_role_con_key, 1) IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): users.role CHECK constraint "%" references additional columns (%).',
      v_role_con_name, v_role_raw_def;
  END IF;

  -- DB5-010: Use PostgreSQL ARE negative lookahead `::text(?![A-Za-z0-9_])`
  -- (NEVER `\b`, which matches ASCII backspace 0x08 in PostgreSQL regexes).
  v_role_norm_def := btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(v_role_raw_def, '^CHECK[[:space:]]+', '', 'i'),
        '::text(?![A-Za-z0-9_])',
        '',
        'gi'
      ),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );

  IF NOT (
    v_role_norm_def ~ '^\({0,2}role = ANY \(ARRAY\[(''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\]\)\){0,2}$'
    OR v_role_norm_def ~ '^\({0,2}role IN \((''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\)\){0,2}$'
    OR v_role_norm_def ~ '^\({0,2}\(?role = ''[a-z0-9_]+''\)?( OR \(?role = ''[a-z0-9_]+''\)?)*\){0,2}$'
  ) THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): users.role CHECK constraint "%" does not match an approved canonical exact-set expression: %',
      v_role_con_name, v_role_raw_def;
  END IF;

  SELECT
    ARRAY_AGG(m[1] ORDER BY m[1]),
    ARRAY_AGG(DISTINCT m[1] ORDER BY m[1])
  INTO v_role_literals, v_role_distinct
  FROM regexp_matches(v_role_norm_def, '''([a-z0-9_]+)''', 'g') AS m;

  IF v_role_literals IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate']
     OR v_role_distinct IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate']
  THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-001): users.role CHECK constraint "%" permits unexpected role set (%). Expected exactly {cedec_admin, employer, graduate}.',
      v_role_con_name, COALESCE(array_to_string(v_role_distinct, ', '), 'NONE');
  END IF;

  -- 1e. DB5-002 & DB5-008 (Strict One-Time Migration): Abort if ANY of the 15 proposed
  --     columns already exists on public.graduate_profiles.
  SELECT ARRAY(
    SELECT format('%s (type=%s, notnull=%s, default=%s)',
      a.attname,
      format_type(a.atttypid, a.atttypmod),
      a.attnotnull,
      COALESCE(pg_get_expr(ad.adbin, ad.adrelid), 'NULL')
    )
    FROM unnest(ARRAY[
      'academic_stage',
      'opportunity_preference',
      'expected_graduation_month',
      'cgpa',
      'cgpa_scale',
      'headline',
      'current_location',
      'linkedin_url',
      'github_url',
      'other_links',
      'additional_education',
      'work_experiences',
      'projects',
      'activities_awards',
      'detailed_certifications'
    ]) AS proposed_col
    JOIN pg_attribute a
      ON a.attrelid = 'public.graduate_profiles'::regclass
     AND a.attname = proposed_col
     AND a.attnum > 0
     AND NOT a.attisdropped
    LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
  ) INTO v_existing_cols;

  IF array_length(v_existing_cols, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-002/DB5-008): strict one-time migration refused because proposed graduate_profiles column(s) already exist: %. Run database/verify_step_5b2.sql to inspect current state.',
      array_to_string(v_existing_cols, '; ');
  END IF;

  -- 1f. DB5-003 & DB5-008: Abort if public.graduate_private_profiles already exists
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'graduate_private_profiles'
  ) THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-003/DB5-008): strict one-time migration refused because public.graduate_private_profiles already exists. Never drop or silently repair an existing table; inspect it with database/verify_step_5b2.sql.';
  END IF;

  -- 1g. DB5-004 & DB5-008: Abort if ANY proposed constraint name already exists in public
  SELECT ARRAY(
    SELECT format('%s on %s (%s)', con.conname, t.relname, pg_get_constraintdef(con.oid))
    FROM unnest(ARRAY[
      'chk_gp_academic_stage',
      'chk_gp_opportunity_preference',
      'chk_gp_expected_graduation_month',
      'chk_gp_cgpa_and_scale',
      'chk_gp_headline_length',
      'chk_gp_current_location_length',
      'chk_gp_linkedin_url',
      'chk_gp_github_url',
      'chk_gp_other_links_array',
      'chk_gp_additional_education_array',
      'chk_gp_work_experiences_array',
      'chk_gp_projects_array',
      'chk_gp_activities_awards_array',
      'chk_gp_detailed_certifications_array',
      'uq_graduate_profiles_id_user_id',
      'fk_gpp_graduate_owner',
      'fk_gpp_user',
      'chk_gpp_professional_references_array',
      'chk_gpp_profile_photo_path',
      'chk_gpp_resume_preferences_object'
    ]) AS proposed_con
    JOIN pg_constraint con
      ON con.conname = proposed_con
     AND con.connamespace = 'public'::regnamespace
    JOIN pg_class t ON t.oid = con.conrelid
  ) INTO v_existing_constraints;

  IF array_length(v_existing_constraints, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-004/DB5-008): proposed constraint name(s) already exist in public schema: %',
      array_to_string(v_existing_constraints, '; ');
  END IF;

  -- 1h. DB5-005 & DB5-008: Abort if ANY proposed index name already exists in public
  --     across ALL pg_class relation kinds (tables, indexes, views, sequences, types, etc.).
  SELECT ARRAY(
    SELECT format('%s (relkind=%s%s)',
      obj.relname,
      obj.relkind,
      CASE WHEN obj.relkind IN ('i', 'I') THEN ', ' || pg_get_indexdef(obj.oid) ELSE '' END
    )
    FROM unnest(ARRAY[
      'idx_graduate_profiles_academic_stage',
      'idx_graduate_profiles_opportunity_preference',
      'uq_graduate_profiles_id_user_id',
      'graduate_private_profiles_pkey',
      'graduate_private_profiles_user_id_key'
    ]) AS proposed_idx
    JOIN pg_class obj
      ON obj.relname = proposed_idx
     AND obj.relnamespace = 'public'::regnamespace
  ) INTO v_existing_indexes;

  IF array_length(v_existing_indexes, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c aborted (DB5-005/DB5-008): proposed index name(s) conflict with existing public relation(s): %',
      array_to_string(v_existing_indexes, '; ');
  END IF;

  -- 1i. Verify baseline ownership integrity and photo-segment-safe graduate IDs
  --     before adding composite uniqueness (uses literal position(), never LIKE '%\%').
  SELECT
    (SELECT COUNT(*) FROM public.graduate_profiles gp LEFT JOIN public.users u ON u.id = gp.user_id WHERE u.id IS NULL)
    + (SELECT COUNT(*) FROM public.graduate_profiles WHERE id IS NULL OR user_id IS NULL)
    + (SELECT COUNT(*) - COUNT(DISTINCT user_id) FROM public.graduate_profiles)
    + (SELECT COUNT(*) FROM public.graduate_profiles WHERE position('/' IN id) > 0 OR position('\' IN id) > 0 OR position('..' IN id) > 0 OR btrim(id) = '')
  INTO v_bad_ownership_count;

  IF v_bad_ownership_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c aborted: detected % baseline ownership, FK, or unsafe graduate_id issue(s) in public.graduate_profiles.',
      v_bad_ownership_count;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 2: ADDITIVE COLUMNS ON public.graduate_profiles (15 Approved Fields)
-- -----------------------------------------------------------------------------
-- No `IF NOT EXISTS` is used here because Section 1 enforces strict one-time
-- execution and aborts on any pre-existing column or schema drift.
-- Existing records remain completely untouched (zero backfill / classification).

ALTER TABLE public.graduate_profiles
  -- Academic & opportunity fields (5)
  ADD COLUMN academic_stage TEXT DEFAULT NULL,
  ADD COLUMN opportunity_preference TEXT DEFAULT NULL,
  ADD COLUMN expected_graduation_month TEXT DEFAULT NULL,
  ADD COLUMN cgpa NUMERIC(5, 2) DEFAULT NULL,
  ADD COLUMN cgpa_scale NUMERIC(5, 2) DEFAULT NULL,
  -- Professional information fields (5)
  ADD COLUMN headline TEXT DEFAULT '',
  ADD COLUMN current_location TEXT DEFAULT '',
  ADD COLUMN linkedin_url TEXT DEFAULT '',
  ADD COLUMN github_url TEXT DEFAULT '',
  ADD COLUMN other_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Structured profile JSONB arrays (5) — preserve all existing flat legacy fields
  ADD COLUMN additional_education JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN work_experiences JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN projects JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN activities_awards JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN detailed_certifications JSONB NOT NULL DEFAULT '[]'::jsonb;

-- -----------------------------------------------------------------------------
-- SECTION 3: INTEGRITY CONSTRAINTS & PARTIAL INDEXES ON public.graduate_profiles
-- -----------------------------------------------------------------------------
-- DB5-004:
--   - Every CHECK expression explicitly prevents accidental acceptance through
--     PostgreSQL 3-valued NULL evaluation.
--   - Every JSONB array CHECK uses explicit `CASE WHEN jsonb_typeof(...) = 'array'
--     THEN jsonb_array_length(...) <= N ELSE FALSE END` so PostgreSQL can NEVER
--     evaluate `jsonb_array_length()` against a non-array JSONB value.

ALTER TABLE public.graduate_profiles
  ADD CONSTRAINT chk_gp_academic_stage
    CHECK (
      CASE
        WHEN academic_stage IS NULL THEN TRUE
        ELSE academic_stage IN (
          'active_student',
          'final_year_student',
          'fresh_graduate',
          'experienced_alumni',
          'continuing_studies'
        )
      END
    ),
  ADD CONSTRAINT chk_gp_opportunity_preference
    CHECK (
      CASE
        WHEN opportunity_preference IS NULL THEN TRUE
        ELSE opportunity_preference IN (
          'internship',
          'full_time',
          'part_time',
          'open_to_multiple',
          'not_currently_seeking'
        )
      END
    ),
  ADD CONSTRAINT chk_gp_expected_graduation_month
    CHECK (
      CASE
        WHEN expected_graduation_month IS NULL THEN TRUE
        ELSE expected_graduation_month ~ '^(198[0-9]|199[0-9]|20[0-2][0-9]|203[0-5])-(0[1-9]|1[0-2])$'
      END
    ),
  ADD CONSTRAINT chk_gp_cgpa_and_scale
    CHECK (
      CASE
        WHEN cgpa IS NULL AND cgpa_scale IS NULL THEN TRUE
        WHEN cgpa IS NOT NULL AND cgpa_scale IS NOT NULL THEN (
          cgpa >= 0
          AND cgpa_scale > 0
          AND cgpa_scale <= 100
          AND cgpa <= cgpa_scale
        )
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_headline_length
    CHECK (
      CASE
        WHEN headline IS NULL THEN TRUE
        ELSE char_length(headline) <= 120
      END
    ),
  ADD CONSTRAINT chk_gp_current_location_length
    CHECK (
      CASE
        WHEN current_location IS NULL THEN TRUE
        ELSE char_length(current_location) <= 120
      END
    ),
  ADD CONSTRAINT chk_gp_linkedin_url
    CHECK (
      CASE
        WHEN linkedin_url IS NULL OR linkedin_url = '' THEN TRUE
        ELSE (char_length(linkedin_url) <= 300 AND linkedin_url ~* '^https?://')
      END
    ),
  ADD CONSTRAINT chk_gp_github_url
    CHECK (
      CASE
        WHEN github_url IS NULL OR github_url = '' THEN TRUE
        ELSE (char_length(github_url) <= 300 AND github_url ~* '^https?://')
      END
    ),
  ADD CONSTRAINT chk_gp_other_links_array
    CHECK (
      CASE
        WHEN jsonb_typeof(other_links) = 'array' THEN jsonb_array_length(other_links) <= 3
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_additional_education_array
    CHECK (
      CASE
        WHEN jsonb_typeof(additional_education) = 'array' THEN jsonb_array_length(additional_education) <= 5
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_work_experiences_array
    CHECK (
      CASE
        WHEN jsonb_typeof(work_experiences) = 'array' THEN jsonb_array_length(work_experiences) <= 15
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_projects_array
    CHECK (
      CASE
        WHEN jsonb_typeof(projects) = 'array' THEN jsonb_array_length(projects) <= 15
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_activities_awards_array
    CHECK (
      CASE
        WHEN jsonb_typeof(activities_awards) = 'array' THEN jsonb_array_length(activities_awards) <= 15
        ELSE FALSE
      END
    ),
  ADD CONSTRAINT chk_gp_detailed_certifications_array
    CHECK (
      CASE
        WHEN jsonb_typeof(detailed_certifications) = 'array' THEN jsonb_array_length(detailed_certifications) <= 15
        ELSE FALSE
      END
    ),
  -- Composite unique constraint backing strict owner-bound FK on graduate_private_profiles
  ADD CONSTRAINT uq_graduate_profiles_id_user_id UNIQUE (id, user_id);

-- Justified partial btree indexes for future CEDeC directory & employer matching filters.
-- No `IF NOT EXISTS` is used because Section 1h already verified clean naming.
CREATE INDEX idx_graduate_profiles_academic_stage
  ON public.graduate_profiles USING btree (academic_stage)
  WHERE academic_stage IS NOT NULL;

CREATE INDEX idx_graduate_profiles_opportunity_preference
  ON public.graduate_profiles USING btree (opportunity_preference)
  WHERE opportunity_preference IS NOT NULL;

-- -----------------------------------------------------------------------------
-- SECTION 4: DEDICATED PRIVATE DATA BOUNDARY (public.graduate_private_profiles)
-- -----------------------------------------------------------------------------
-- Stores owner-private resume fields completely outside `public.graduate_profiles`
-- so existing `SELECT * FROM graduate_profiles` queries, employer previews,
-- referral enrichment, and CEDeC CSV exports cannot accidentally expose them.

CREATE TABLE public.graduate_private_profiles (
  graduate_id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL,
  professional_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  profile_photo_path TEXT DEFAULT NULL,
  resume_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_gpp_graduate_owner
    FOREIGN KEY (graduate_id, user_id)
    REFERENCES public.graduate_profiles (id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_gpp_user
    FOREIGN KEY (user_id)
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  CONSTRAINT chk_gpp_professional_references_array
    CHECK (
      CASE
        WHEN jsonb_typeof(professional_references) = 'array' THEN jsonb_array_length(professional_references) <= 3
        ELSE FALSE
      END
    ),
  -- DB5-007: Owner-bound profile photograph storage path.
  -- Compares the middle path segment directly with the row's `graduate_id` via
  -- `split_part(profile_photo_path, '/', 2) = graduate_id` (NEVER interpolates
  -- `graduate_id` into a regular expression).
  CONSTRAINT chk_gpp_profile_photo_path
    CHECK (
      CASE
        WHEN profile_photo_path IS NULL THEN TRUE
        ELSE (
          char_length(profile_photo_path) <= 255
          AND position('..' IN profile_photo_path) = 0
          AND position('\' IN profile_photo_path) = 0
          AND position('://' IN profile_photo_path) = 0
          AND left(profile_photo_path, 1) <> '/'
          AND profile_photo_path !~* '^(https?:|data:|blob:|file:)'
          AND COALESCE(array_length(string_to_array(profile_photo_path, '/'), 1), 0) = 3
          AND split_part(profile_photo_path, '/', 1) = 'graduates'
          AND char_length(split_part(profile_photo_path, '/', 2)) > 0
          AND split_part(profile_photo_path, '/', 2) = graduate_id
          AND split_part(profile_photo_path, '/', 3) ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(jpg|jpeg|png|webp)$'
        )
      END
    ),
  CONSTRAINT chk_gpp_resume_preferences_object
    CHECK (
      CASE
        WHEN jsonb_typeof(resume_preferences) = 'object' THEN TRUE
        ELSE FALSE
      END
    )
);

-- Enable Row Level Security explicitly with zero permissive public policies.
ALTER TABLE public.graduate_private_profiles ENABLE ROW LEVEL SECURITY;

-- Strip all direct privileges (including TRUNCATE, REFERENCES, TRIGGER, and PG 17 MAINTAIN)
-- from PUBLIC, anon, authenticated, and service_role, then grant strictly minimal CRUD
-- without GRANT OPTION to service_role only.
REVOKE ALL ON TABLE public.graduate_private_profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.graduate_private_profiles TO service_role;

-- -----------------------------------------------------------------------------
-- SECTION 5: COMPREHENSIVE PRE-COMMIT INTEGRITY ASSERTIONS (DB5-001..DB5-007)
--   Any failure raises an exception and rolls back the entire transaction.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_mismatches TEXT[];
  v_priv_oid OID := 'public.graduate_private_profiles'::regclass;
  v_gp_oid OID := 'public.graduate_profiles'::regclass;
  v_priv_rls BOOLEAN;
  v_priv_policy_count INTEGER;
  v_priv_trigger_count INTEGER;
  v_priv_rule_count INTEGER;
  v_priv_row_count BIGINT;
  v_auto_stage_count BIGINT;
  v_auto_opp_count BIGINT;
  v_is_pg17 BOOLEAN := (current_setting('server_version_num')::INTEGER >= 170000);
  v_priv TEXT;
  v_role TEXT;
  v_priv_list TEXT[];
  v_col_grant_count INTEGER;
  v_direct_acl_bad INTEGER;
  v_role_attnum SMALLINT;
  v_role_type TEXT;
  v_role_not_null BOOLEAN;
  v_role_gen pg_catalog."char";
  v_role_ident pg_catalog."char";
  v_role_con_count INTEGER;
  v_role_con_validated BOOLEAN;
  v_role_con_key SMALLINT[];
  v_role_raw_def TEXT;
  v_role_norm_def TEXT;
  v_role_literals TEXT[];
  v_role_distinct TEXT[];
  v_public_acl_count INTEGER;
BEGIN
  -- 5a. DB5-002: Verify all 15 new graduate_profiles columns match EXACT type,
  --     typmod (numeric(5,2)), nullability, default, non-generated, non-identity.
  SELECT ARRAY(
    SELECT format('graduate_profiles.%s (type=%s vs %s, notnull=%s vs %s, def=%s vs %s)',
      spec.col_name,
      COALESCE(format_type(a.atttypid, a.atttypmod), 'MISSING'), spec.expected_type,
      COALESCE(a.attnotnull::TEXT, 'MISSING'), spec.expected_not_null::TEXT,
      COALESCE(pg_get_expr(ad.adbin, ad.adrelid), 'NULL'), COALESCE(spec.expected_default, 'NULL')
    )
    FROM (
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
    ) AS spec(col_name, expected_type, expected_not_null, expected_default)
    LEFT JOIN pg_attribute a
      ON a.attrelid = v_gp_oid
     AND a.attname = spec.col_name
     AND a.attnum > 0
     AND NOT a.attisdropped
    LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
    WHERE a.attnum IS NULL
       OR format_type(a.atttypid, a.atttypmod) IS DISTINCT FROM spec.expected_type
       OR a.attnotnull IS DISTINCT FROM spec.expected_not_null
       OR a.attgenerated IS DISTINCT FROM ''::pg_catalog."char"
       OR a.attidentity IS DISTINCT FROM ''::pg_catalog."char"
       OR (
         CASE
           WHEN pg_get_expr(ad.adbin, ad.adrelid) IS NULL
                OR btrim(pg_get_expr(ad.adbin, ad.adrelid)) ~* '^NULL(::[a-z0-9_ (),]+)?$' THEN NULL
           ELSE btrim(pg_get_expr(ad.adbin, ad.adrelid))
         END
       ) IS DISTINCT FROM spec.expected_default
  ) INTO v_mismatches;

  IF array_length(v_mismatches, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-002): graduate_profiles column mismatch: %',
      array_to_string(v_mismatches, '; ');
  END IF;

  -- 5b. DB5-003: Verify public.graduate_private_profiles has EXACTLY the 6 approved columns
  IF (
    SELECT COUNT(*)
    FROM pg_attribute
    WHERE attrelid = v_priv_oid AND attnum > 0 AND NOT attisdropped
  ) <> 6 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003): public.graduate_private_profiles does not have exactly 6 columns.';
  END IF;

  SELECT ARRAY(
    SELECT format('graduate_private_profiles.%s (type=%s vs %s, notnull=%s vs %s, def=%s)',
      spec.col_name,
      COALESCE(format_type(a.atttypid, a.atttypmod), 'MISSING'), spec.expected_type,
      COALESCE(a.attnotnull::TEXT, 'MISSING'), spec.expected_not_null::TEXT,
      COALESCE(pg_get_expr(ad.adbin, ad.adrelid), 'NULL')
    )
    FROM (
      VALUES
        ('graduate_id',             'text',                     TRUE,  NULL),
        ('user_id',                 'text',                     TRUE,  NULL),
        ('professional_references', 'jsonb',                    TRUE,  '''[]''::jsonb'),
        ('profile_photo_path',      'text',                     FALSE, NULL),
        ('resume_preferences',      'jsonb',                    TRUE,  '''{}''::jsonb'),
        ('updated_at',              'timestamp with time zone', TRUE,  'now()')
    ) AS spec(col_name, expected_type, expected_not_null, expected_default)
    LEFT JOIN pg_attribute a
      ON a.attrelid = v_priv_oid
     AND a.attname = spec.col_name
     AND a.attnum > 0
     AND NOT a.attisdropped
    LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
    WHERE a.attnum IS NULL
       OR format_type(a.atttypid, a.atttypmod) IS DISTINCT FROM spec.expected_type
       OR a.attnotnull IS DISTINCT FROM spec.expected_not_null
       OR a.attgenerated IS DISTINCT FROM ''::pg_catalog."char"
       OR a.attidentity IS DISTINCT FROM ''::pg_catalog."char"
       OR (
         CASE
           WHEN spec.expected_default = 'now()' THEN lower(COALESCE(btrim(pg_get_expr(ad.adbin, ad.adrelid)), '')) NOT IN ('now()', 'current_timestamp')
           WHEN pg_get_expr(ad.adbin, ad.adrelid) IS NULL
                OR btrim(pg_get_expr(ad.adbin, ad.adrelid)) ~* '^NULL(::[a-z0-9_ (),]+)?$' THEN spec.expected_default IS NOT NULL
           ELSE btrim(pg_get_expr(ad.adbin, ad.adrelid)) IS DISTINCT FROM spec.expected_default
         END
       )
  ) INTO v_mismatches;

  IF array_length(v_mismatches, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003): graduate_private_profiles column mismatch: %',
      array_to_string(v_mismatches, '; ');
  END IF;

  -- 5c. DB5-003 & DB5-004: Verify all 22 expected constraints (20 named + PK + UNIQUE)
  --     exist, match exact type, columns/order, referenced table/columns, FK ON DELETE CASCADE,
  --     and convalidated = TRUE.
  SELECT ARRAY(
    SELECT format('%s.%s (exists=%s, type=%s/%s, validated=%s, cols=%s/%s, ref=%s, del=%s)',
      spec.tbl_name, spec.con_name,
      (con.oid IS NOT NULL)::TEXT,
      COALESCE(con.contype::TEXT, 'NONE'), spec.expected_contype,
      COALESCE(con.convalidated::TEXT, 'FALSE'),
      COALESCE(actual_cols.cols::TEXT, 'NONE'), spec.expected_cols::TEXT,
      COALESCE(ref_tbl.relname, 'NONE'),
      COALESCE(con.confdeltype::TEXT, 'NONE')
    )
    FROM (
      VALUES
        ('graduate_profiles',         'chk_gp_academic_stage',                 'c', ARRAY['academic_stage'],          NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_opportunity_preference',         'c', ARRAY['opportunity_preference'],  NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_expected_graduation_month',      'c', ARRAY['expected_graduation_month'], NULL,              NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_cgpa_and_scale',                 'c', ARRAY['cgpa', 'cgpa_scale'],      NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_headline_length',                'c', ARRAY['headline'],                NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_current_location_length',        'c', ARRAY['current_location'],        NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_linkedin_url',                   'c', ARRAY['linkedin_url'],            NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_github_url',                     'c', ARRAY['github_url'],              NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_other_links_array',              'c', ARRAY['other_links'],             NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_additional_education_array',     'c', ARRAY['additional_education'],    NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_work_experiences_array',         'c', ARRAY['work_experiences'],        NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_projects_array',                 'c', ARRAY['projects'],                NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_activities_awards_array',        'c', ARRAY['activities_awards'],       NULL,                NULL,                        NULL),
        ('graduate_profiles',         'chk_gp_detailed_certifications_array',  'c', ARRAY['detailed_certifications'], NULL,                NULL,                        NULL),
        ('graduate_profiles',         'uq_graduate_profiles_id_user_id',       'u', ARRAY['id', 'user_id'],           NULL,                NULL,                        NULL),
        ('graduate_private_profiles', 'graduate_private_profiles_pkey',        'p', ARRAY['graduate_id'],             NULL,                NULL,                        NULL),
        ('graduate_private_profiles', 'graduate_private_profiles_user_id_key', 'u', ARRAY['user_id'],                 NULL,                NULL,                        NULL),
        ('graduate_private_profiles', 'fk_gpp_graduate_owner',                 'f', ARRAY['graduate_id', 'user_id'],  'graduate_profiles', ARRAY['id', 'user_id'],      'c'),
        ('graduate_private_profiles', 'fk_gpp_user',                           'f', ARRAY['user_id'],                 'users',             ARRAY['id'],                 'c'),
        ('graduate_private_profiles', 'chk_gpp_professional_references_array', 'c', ARRAY['professional_references'], NULL,                NULL,                        NULL),
        ('graduate_private_profiles', 'chk_gpp_profile_photo_path',            'c', ARRAY['graduate_id', 'profile_photo_path'], NULL,      NULL,                        NULL),
        ('graduate_private_profiles', 'chk_gpp_resume_preferences_object',     'c', ARRAY['resume_preferences'],      NULL,                NULL,                        NULL)
    ) AS spec(tbl_name, con_name, expected_contype, expected_cols, expected_ref_tbl, expected_ref_cols, expected_del)
    LEFT JOIN pg_class t ON t.relname = spec.tbl_name AND t.relnamespace = 'public'::regnamespace
    LEFT JOIN pg_constraint con ON con.conrelid = t.oid AND con.conname = spec.con_name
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
    ) AS actual_cols ON TRUE
    LEFT JOIN LATERAL (
      SELECT ARRAY_AGG(a.attname::TEXT ORDER BY ord) AS ref_cols
      FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
      JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum
    ) AS actual_ref_cols ON con.contype = 'f'
    WHERE con.oid IS NULL
       OR con.contype::TEXT <> spec.expected_contype
       OR con.convalidated IS DISTINCT FROM TRUE
       OR con.condeferrable IS DISTINCT FROM FALSE
       OR con.condeferred IS DISTINCT FROM FALSE
       OR actual_cols.cols IS DISTINCT FROM spec.expected_cols
       OR (spec.expected_ref_tbl IS NOT NULL AND ref_tbl.relname IS DISTINCT FROM spec.expected_ref_tbl)
       OR (spec.expected_ref_cols IS NOT NULL AND actual_ref_cols.ref_cols IS DISTINCT FROM spec.expected_ref_cols)
       OR (spec.expected_del IS NOT NULL AND con.confdeltype::TEXT IS DISTINCT FROM spec.expected_del)
       OR (
         spec.con_name = 'chk_gpp_profile_photo_path'
         AND pg_get_constraintdef(con.oid) NOT LIKE '%split_part(profile_photo_path%'
       )
  ) INTO v_mismatches;

  IF array_length(v_mismatches, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003/DB5-004): constraint mismatch: %',
      array_to_string(v_mismatches, '; ');
  END IF;

  -- 5d. DB5-005: Verify all 5 Step 5B.2 indexes (table, btree, uniqueness, ordered columns,
  --     operator class, default collation, non-expression key columns, no INCLUDE columns,
  --     partial predicate, indisvalid=TRUE, indisready=TRUE).
  SELECT ARRAY(
    SELECT format('%s (tbl=%s, am=%s, uniq=%s, valid=%s, ready=%s, cols=%s, opclasses=%s, pred=%s)',
      spec.idx_name,
      COALESCE(tbl.relname, 'MISSING'),
      COALESCE(am.amname, 'NONE'),
      COALESCE(i.indisunique::TEXT, 'NONE'),
      COALESCE(i.indisvalid::TEXT, 'NONE'),
      COALESCE(i.indisready::TEXT, 'NONE'),
      COALESCE(idx_cols.cols::TEXT, 'NONE'),
      COALESCE(idx_opclasses.opclasses::TEXT, 'NONE'),
      COALESCE(pg_get_expr(i.indpred, i.indrelid), 'NONE')
    )
    FROM (
      VALUES
        ('idx_graduate_profiles_academic_stage',         'graduate_profiles',         FALSE, ARRAY['academic_stage'],         ARRAY['text_ops'],             'academic_stage IS NOT NULL'),
        ('idx_graduate_profiles_opportunity_preference', 'graduate_profiles',         FALSE, ARRAY['opportunity_preference'], ARRAY['text_ops'],             'opportunity_preference IS NOT NULL'),
        ('uq_graduate_profiles_id_user_id',              'graduate_profiles',         TRUE,  ARRAY['id', 'user_id'],          ARRAY['text_ops', 'text_ops'], NULL),
        ('graduate_private_profiles_pkey',               'graduate_private_profiles', TRUE,  ARRAY['graduate_id'],            ARRAY['text_ops'],             NULL),
        ('graduate_private_profiles_user_id_key',        'graduate_private_profiles', TRUE,  ARRAY['user_id'],                ARRAY['text_ops'],             NULL)
    ) AS spec(idx_name, expected_tbl, expected_unique, expected_cols, expected_opclasses, expected_pred)
    LEFT JOIN pg_class idx
      ON idx.relname = spec.idx_name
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
    WHERE idx.oid IS NULL
       OR tbl.relname IS DISTINCT FROM spec.expected_tbl
       OR am.amname IS DISTINCT FROM 'btree'
       OR i.indisunique IS DISTINCT FROM spec.expected_unique
       OR i.indisvalid IS DISTINCT FROM TRUE
       OR i.indisready IS DISTINCT FROM TRUE
       OR i.indnatts IS DISTINCT FROM i.indnkeyatts
       OR i.indexprs IS NOT NULL
       OR idx_cols.all_plain_cols IS DISTINCT FROM TRUE
       OR idx_cols.cols IS DISTINCT FROM spec.expected_cols
       OR idx_opclasses.opclasses IS DISTINCT FROM spec.expected_opclasses
       OR (
         CASE
           WHEN spec.expected_pred IS NULL THEN i.indpred IS NOT NULL
           ELSE regexp_replace(btrim(COALESCE(pg_get_expr(i.indpred, i.indrelid), ''), '() '), '[[:space:]]+', ' ', 'g')
                IS DISTINCT FROM spec.expected_pred
         END
       )
  ) INTO v_mismatches;

  IF array_length(v_mismatches, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-005): index mismatch: %',
      array_to_string(v_mismatches, '; ');
  END IF;

  -- 5e. DB5-003 & DB5-006: Verify RLS enabled, 0 RLS policies, 0 unexpected triggers/rules
  SELECT c.relrowsecurity INTO v_priv_rls
  FROM pg_class c
  WHERE c.oid = v_priv_oid;

  IF v_priv_rls IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003/DB5-006): RLS is not enabled on public.graduate_private_profiles.';
  END IF;

  SELECT COUNT(*) INTO v_priv_policy_count
  FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'graduate_private_profiles';

  IF v_priv_policy_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003/DB5-006): expected 0 RLS policies on public.graduate_private_profiles, found %.',
      v_priv_policy_count;
  END IF;

  SELECT COUNT(*) INTO v_priv_trigger_count
  FROM pg_trigger
  WHERE tgrelid = v_priv_oid AND NOT tgisinternal;

  SELECT COUNT(*) INTO v_priv_rule_count
  FROM pg_rewrite
  WHERE ev_class = v_priv_oid AND rulename <> '_RETURN';

  IF v_priv_trigger_count <> 0 OR v_priv_rule_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-003): unexpected triggers (%) or rules (%) on public.graduate_private_profiles.',
      v_priv_trigger_count, v_priv_rule_count;
  END IF;

  -- 5f. DB5-006 & DB5-009: Comprehensive effective, direct ACL, PUBLIC (OID 0),
  --     column-level, and grant-option privilege assertions on public.graduate_private_profiles.
  v_priv_list := ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  IF v_is_pg17 THEN
    v_priv_list := array_append(v_priv_list, 'MAINTAIN');
  END IF;

  -- DB5-009: Verify PUBLIC (grantee OID 0) has ZERO privileges or grant options via ACL metadata
  SELECT COUNT(*) INTO v_public_acl_count
  FROM pg_class c
  CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS acl
  WHERE c.oid = v_priv_oid
    AND acl.grantee = 0;

  IF v_public_acl_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006/DB5-009): PUBLIC (grantee OID 0) retains % ACL entry/entries on public.graduate_private_profiles.',
      v_public_acl_count;
  END IF;

  -- Zero effective privileges and zero grant options for actual roles anon and authenticated
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    FOREACH v_priv IN ARRAY v_priv_list
    LOOP
      IF has_table_privilege(v_role, v_priv_oid, v_priv)
         OR has_table_privilege(v_role, v_priv_oid, v_priv || ' WITH GRANT OPTION') THEN
        RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): role "%" retains effective "%" privilege on public.graduate_private_profiles (check inherited privileges or default ACLs).',
          v_role, v_priv;
      END IF;
    END LOOP;
  END LOOP;

  -- Required CRUD (without GRANT OPTION) and zero excess privileges for service_role
  FOREACH v_priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']
  LOOP
    IF NOT has_table_privilege('service_role', v_priv_oid, v_priv) THEN
      RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): service_role missing required "%" privilege on public.graduate_private_profiles.',
        v_priv;
    END IF;
    IF has_table_privilege('service_role', v_priv_oid, v_priv || ' WITH GRANT OPTION') THEN
      RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): service_role unexpectedly holds "% WITH GRANT OPTION" on public.graduate_private_profiles.',
        v_priv;
    END IF;
  END LOOP;

  FOREACH v_priv IN ARRAY ARRAY['TRUNCATE', 'REFERENCES', 'TRIGGER']
  LOOP
    IF has_table_privilege('service_role', v_priv_oid, v_priv) THEN
      RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): service_role retains excess "%" privilege on public.graduate_private_profiles.',
        v_priv;
    END IF;
  END LOOP;

  IF v_is_pg17 AND has_table_privilege('service_role', v_priv_oid, 'MAINTAIN') THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): service_role retains excess PG 17 "MAINTAIN" privilege on public.graduate_private_profiles.';
  END IF;

  -- Direct ACL check: no PUBLIC/anon/authenticated entries, no grantable service_role entries
  SELECT COUNT(*) INTO v_direct_acl_bad
  FROM pg_class c
  CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS acl
  WHERE c.oid = v_priv_oid
    AND (
      acl.grantee = 0
      OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated')
      OR (
        pg_get_userbyid(acl.grantee) = 'service_role'
        AND (acl.privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE') OR acl.is_grantable)
      )
    );

  IF v_direct_acl_bad <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): unexpected direct ACL entry found on public.graduate_private_profiles.';
  END IF;

  -- Explicit column-level grant check on public.graduate_private_profiles (including PUBLIC OID 0)
  SELECT COUNT(*) INTO v_col_grant_count
  FROM pg_attribute a
  CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
  WHERE a.attrelid = v_priv_oid
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attacl IS NOT NULL
    AND (
      acl.grantee = 0
      OR pg_get_userbyid(acl.grantee) IN ('anon', 'authenticated', 'service_role')
    );

  IF v_col_grant_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-006): unexpected explicit column-level grant(s) found on public.graduate_private_profiles.';
  END IF;

  -- 5g. DB5-001 & DB5-010 full post-DDL re-assertion: confirm public.users.role
  --     column and exact validated 3-role canonical CHECK constraint remain untouched.
  SELECT
    a.attnum,
    format_type(a.atttypid, a.atttypmod),
    a.attnotnull,
    a.attgenerated,
    a.attidentity
  INTO v_role_attnum, v_role_type, v_role_not_null, v_role_gen, v_role_ident
  FROM pg_attribute a
  WHERE a.attrelid = 'public.users'::regclass
    AND a.attname = 'role'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_role_attnum IS NULL
     OR v_role_type IS DISTINCT FROM 'text'
     OR v_role_not_null IS DISTINCT FROM TRUE
     OR v_role_gen IS DISTINCT FROM ''::pg_catalog."char"
     OR v_role_ident IS DISTINCT FROM ''::pg_catalog."char" THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-001): public.users.role column drifted unexpectedly (type=%, not_null=%, gen=%, ident=%).',
      COALESCE(v_role_type, 'MISSING'), COALESCE(v_role_not_null::TEXT, 'MISSING'),
      CASE WHEN v_role_attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(v_role_gen::TEXT, ''), 'none') END,
      CASE WHEN v_role_attnum IS NULL THEN 'MISSING' ELSE COALESCE(NULLIF(v_role_ident::TEXT, ''), 'none') END;
  END IF;

  SELECT COUNT(*) INTO v_role_con_count
  FROM pg_constraint con
  WHERE con.conrelid = 'public.users'::regclass
    AND con.contype = 'c'
    AND v_role_attnum = ANY(con.conkey);

  IF v_role_con_count <> 1 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-001): expected exactly 1 CHECK constraint on public.users.role, found %.',
      v_role_con_count;
  END IF;

  SELECT con.convalidated, con.conkey, pg_get_constraintdef(con.oid)
  INTO v_role_con_validated, v_role_con_key, v_role_raw_def
  FROM pg_constraint con
  WHERE con.conrelid = 'public.users'::regclass
    AND con.contype = 'c'
    AND v_role_attnum = ANY(con.conkey);

  IF v_role_con_validated IS DISTINCT FROM TRUE OR array_length(v_role_con_key, 1) IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-001): public.users.role CHECK constraint validation or column binding drifted.';
  END IF;

  v_role_norm_def := btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(COALESCE(v_role_raw_def, ''), '^CHECK[[:space:]]+', '', 'i'),
        '::text(?![A-Za-z0-9_])', '', 'gi'
      ),
      '[[:space:]]+', ' ', 'g'
    )
  );

  IF NOT (
    v_role_norm_def ~ '^\({0,2}role = ANY \(ARRAY\[(''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\]\)\){0,2}$'
    OR v_role_norm_def ~ '^\({0,2}role IN \((''[a-z0-9_]+''(, ''[a-z0-9_]+'')*)\)\){0,2}$'
    OR v_role_norm_def ~ '^\({0,2}\(?role = ''[a-z0-9_]+''\)?( OR \(?role = ''[a-z0-9_]+''\)?)*\){0,2}$'
  ) THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-001/DB5-010): public.users.role constraint is not in canonical exact-set form: %',
      v_role_raw_def;
  END IF;

  SELECT
    ARRAY_AGG(m[1] ORDER BY m[1]),
    ARRAY_AGG(DISTINCT m[1] ORDER BY m[1])
  INTO v_role_literals, v_role_distinct
  FROM regexp_matches(v_role_norm_def, '''([a-z0-9_]+)''', 'g') AS m;

  IF v_role_literals IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate']
     OR v_role_distinct IS DISTINCT FROM ARRAY['cedec_admin', 'employer', 'graduate'] THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed (DB5-001/DB5-010): public.users.role constraint drifted unexpectedly (%).',
      COALESCE(array_to_string(v_role_distinct, ', '), 'NONE');
  END IF;

  -- 5h. Confirm zero unexpected private records or auto-classifications were created
  SELECT COUNT(*) INTO v_priv_row_count FROM public.graduate_private_profiles;
  SELECT COUNT(*) INTO v_auto_stage_count FROM public.graduate_profiles WHERE academic_stage IS NOT NULL;
  SELECT COUNT(*) INTO v_auto_opp_count FROM public.graduate_profiles WHERE opportunity_preference IS NOT NULL;

  IF v_priv_row_count <> 0 OR v_auto_stage_count <> 0 OR v_auto_opp_count <> 0 THEN
    RAISE EXCEPTION 'Step 5B.2c post-DDL assertion failed: unexpected auto-populated rows detected (private=%, stage=%, opp=%).',
      v_priv_row_count, v_auto_stage_count, v_auto_opp_count;
  END IF;
END $$;

COMMIT;
