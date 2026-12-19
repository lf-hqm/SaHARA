-- =============================================================================
-- SaHARA — Step 5B.2: Additive Profile & Private Resume Foundation Migration
-- =============================================================================
-- DO NOT EXECUTE WITHOUT:
--   1. Running `database/preflight_step_5b2.sql` (read-only) and reviewing results.
--   2. Taking and verifying a manual logical backup (pg_dump) on Free-tier Supabase.
--   3. Obtaining explicit project owner approval for Step 5B.3 execution.
--
-- Scope (strictly additive & backward-compatible):
--   1. Validates all preconditions before applying any DDL (fails fast on drift).
--   2. Adds 15 optional/defaulted extended profile columns to `public.graduate_profiles`
--      while preserving every existing column, constraint, role, and record untouched.
--   3. Adds a composite uniqueness constraint `uq_graduate_profiles_id_user_id` on
--      `public.graduate_profiles(id, user_id)` so private records are mathematically
--      bound to the exact matching profile owner.
--   4. Adds two justified partial indexes on `academic_stage` and
--      `opportunity_preference` (zero index overhead on unpopulated legacy rows).
--   5. Creates dedicated owner-scoped table `public.graduate_private_profiles` for
--      the 3 private resume fields (`professional_references`, `profile_photo_path`,
--      `resume_preferences`), isolating them from existing `SELECT *` queries,
--      employer previews, referral enrichment, and CSV exports.
--   6. Enables RLS explicitly on `public.graduate_private_profiles` and applies
--      explicit least-privilege grants (`service_role`: SELECT, INSERT, UPDATE,
--      DELETE only; `PUBLIC`, `anon`, `authenticated`: zero access).
--   7. Runs in-transaction integrity assertions before committing.
--
-- Explicit non-scope (untouched by this migration):
--   - Does NOT backfill, classify, or modify any existing user or profile rows.
--   - Does NOT recalculate `completion_score` values.
--   - Does NOT modify privileges on the 5 existing tables (see separate optional
--     `database/remediation_step_5b2_existing_table_privileges.sql`).
--   - Does NOT create or overwrite `register_graduate_atomic` (see separate
--     optional `database/remediation_step_5b2_register_rpc.sql`).
--   - Does NOT create Supabase Storage buckets or policies (deferred to Step 5F).
--   - Does NOT introduce any Step 4 tables or super-admin roles.
-- =============================================================================

BEGIN;

-- Bound DDL waiting and execution time to prevent production lock pile-ups.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public;

-- -----------------------------------------------------------------------------
-- SECTION 1: STRICT PRECONDITION CHECKS (Fail safely on unexpected schema drift)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_missing_tables TEXT[];
  v_grad_pk_type TEXT;
  v_grad_uid_type TEXT;
  v_role_check_def TEXT;
BEGIN
  -- 1a. Verify all 5 core tables exist
  SELECT ARRAY(
    SELECT required_tbl
    FROM unnest(ARRAY['users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands']) AS required_tbl
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.tables t
      WHERE t.table_schema = 'public' AND t.table_name = required_tbl
    )
  ) INTO v_missing_tables;

  IF array_length(v_missing_tables, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Step 5B.2 aborted: missing required baseline tables: %', array_to_string(v_missing_tables, ', ');
  END IF;

  -- 1b. Verify graduate_profiles.id and graduate_profiles.user_id remain TEXT
  SELECT data_type INTO v_grad_pk_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'id';

  SELECT data_type INTO v_grad_uid_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'user_id';

  IF v_grad_pk_type IS DISTINCT FROM 'text' OR v_grad_uid_type IS DISTINCT FROM 'text' THEN
    RAISE EXCEPTION 'Step 5B.2 aborted: unexpected graduate_profiles key types (id=%, user_id=%). Expected text.',
      COALESCE(v_grad_pk_type, 'MISSING'), COALESCE(v_grad_uid_type, 'MISSING');
  END IF;

  -- 1c. Verify existing users.role constraint still matches the 3 approved roles (no Step 4 drift)
  SELECT string_agg(pg_get_constraintdef(con.oid), ' | ') INTO v_role_check_def
  FROM pg_constraint con
  JOIN pg_class t ON t.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'users'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%role%';

  IF v_role_check_def IS NULL OR v_role_check_def NOT LIKE '%graduate%' THEN
    RAISE EXCEPTION 'Step 5B.2 aborted: expected users.role check constraint not found.';
  END IF;

  -- 1d. Verify no pre-existing incompatible columns on graduate_profiles
  --     (Avoids silently accepting mismatched types via IF NOT EXISTS.)
  PERFORM 1
  FROM (
    VALUES
      ('academic_stage', 'text'),
      ('opportunity_preference', 'text'),
      ('expected_graduation_month', 'text'),
      ('cgpa', 'numeric'),
      ('cgpa_scale', 'numeric'),
      ('headline', 'text'),
      ('current_location', 'text'),
      ('linkedin_url', 'text'),
      ('github_url', 'text'),
      ('other_links', 'jsonb'),
      ('additional_education', 'jsonb'),
      ('work_experiences', 'jsonb'),
      ('projects', 'jsonb'),
      ('activities_awards', 'jsonb'),
      ('detailed_certifications', 'jsonb')
  ) AS spec(col_name, expected_type)
  JOIN information_schema.columns c
    ON c.table_schema = 'public'
   AND c.table_name = 'graduate_profiles'
   AND c.column_name = spec.col_name
  WHERE c.data_type IS DISTINCT FROM spec.expected_type;

  IF FOUND THEN
    RAISE EXCEPTION 'Step 5B.2 aborted: one or more proposed graduate_profiles columns already exist with an incompatible data type.';
  END IF;

  -- 1e. Verify graduate_private_profiles does not already exist with an incompatible definition
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'graduate_private_profiles'
  ) THEN
    IF (
      SELECT COUNT(*)
      FROM (
        VALUES
          ('graduate_id', 'text'),
          ('user_id', 'text'),
          ('professional_references', 'jsonb'),
          ('profile_photo_path', 'text'),
          ('resume_preferences', 'jsonb'),
          ('updated_at', 'timestamp with time zone')
      ) AS expected_priv(col_name, expected_type)
      JOIN information_schema.columns c
        ON c.table_schema = 'public'
       AND c.table_name = 'graduate_private_profiles'
       AND c.column_name = expected_priv.col_name
       AND c.data_type = expected_priv.expected_type
    ) <> 6 THEN
      RAISE EXCEPTION 'Step 5B.2 aborted: public.graduate_private_profiles already exists with an incompatible column structure.';
    END IF;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 2: ADDITIVE COLUMNS ON public.graduate_profiles (15 fields)
-- -----------------------------------------------------------------------------
-- All columns are nullable or carry safe non-destructive defaults.
-- Existing records remain untouched (no automatic classification or backfill).

DO $$
BEGIN
  -- Academic & opportunity fields (5)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'academic_stage') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN academic_stage TEXT DEFAULT NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'opportunity_preference') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN opportunity_preference TEXT DEFAULT NULL;
  END IF;

  -- Validated YYYY-MM string (avoids fabricating an exact calendar day when only month/year is known)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'expected_graduation_month') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN expected_graduation_month TEXT DEFAULT NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'cgpa') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN cgpa NUMERIC(5, 2) DEFAULT NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'cgpa_scale') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN cgpa_scale NUMERIC(5, 2) DEFAULT NULL;
  END IF;

  -- Professional information fields (5)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'headline') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN headline TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'current_location') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN current_location TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'linkedin_url') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN linkedin_url TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'github_url') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN github_url TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'other_links') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN other_links JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;

  -- Structured profile JSONB arrays (5) — preserve all existing flat FYP/internship/certification fields
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'additional_education') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN additional_education JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'work_experiences') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN work_experiences JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'projects') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN projects JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'activities_awards') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN activities_awards JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'graduate_profiles' AND column_name = 'detailed_certifications') THEN
    ALTER TABLE public.graduate_profiles ADD COLUMN detailed_certifications JSONB NOT NULL DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 3: INTEGRITY CONSTRAINTS ON NEW graduate_profiles COLUMNS
-- -----------------------------------------------------------------------------
-- Added conditionally by exact name only after verifying no conflicting constraint exists.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_academic_stage' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_academic_stage
      CHECK (
        academic_stage IS NULL
        OR academic_stage IN (
          'active_student',
          'final_year_student',
          'fresh_graduate',
          'experienced_alumni',
          'continuing_studies'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_opportunity_preference' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_opportunity_preference
      CHECK (
        opportunity_preference IS NULL
        OR opportunity_preference IN (
          'internship',
          'full_time',
          'part_time',
          'open_to_multiple',
          'not_currently_seeking'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_expected_graduation_month' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_expected_graduation_month
      CHECK (
        expected_graduation_month IS NULL
        OR expected_graduation_month ~ '^(198[0-9]|199[0-9]|20[0-2][0-9]|203[0-5])-(0[1-9]|1[0-2])$'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_cgpa_and_scale' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_cgpa_and_scale
      CHECK (
        (cgpa IS NULL AND cgpa_scale IS NULL)
        OR (
          cgpa IS NOT NULL
          AND cgpa_scale IS NOT NULL
          AND cgpa >= 0
          AND cgpa_scale > 0
          AND cgpa_scale <= 100
          AND cgpa <= cgpa_scale
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_headline_length' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_headline_length
      CHECK (headline IS NULL OR char_length(headline) <= 120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_current_location_length' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_current_location_length
      CHECK (current_location IS NULL OR char_length(current_location) <= 120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_linkedin_url' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_linkedin_url
      CHECK (
        linkedin_url IS NULL
        OR linkedin_url = ''
        OR (char_length(linkedin_url) <= 300 AND linkedin_url ~* '^https?://')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_github_url' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_github_url
      CHECK (
        github_url IS NULL
        OR github_url = ''
        OR (char_length(github_url) <= 300 AND github_url ~* '^https?://')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_other_links_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_other_links_array
      CHECK (jsonb_typeof(other_links) = 'array' AND jsonb_array_length(other_links) <= 3);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_additional_education_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_additional_education_array
      CHECK (jsonb_typeof(additional_education) = 'array' AND jsonb_array_length(additional_education) <= 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_work_experiences_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_work_experiences_array
      CHECK (jsonb_typeof(work_experiences) = 'array' AND jsonb_array_length(work_experiences) <= 15);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_projects_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_projects_array
      CHECK (jsonb_typeof(projects) = 'array' AND jsonb_array_length(projects) <= 15);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_activities_awards_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_activities_awards_array
      CHECK (jsonb_typeof(activities_awards) = 'array' AND jsonb_array_length(activities_awards) <= 15);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_gp_detailed_certifications_array' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT chk_gp_detailed_certifications_array
      CHECK (jsonb_typeof(detailed_certifications) = 'array' AND jsonb_array_length(detailed_certifications) <= 15);
  END IF;

  -- Composite unique constraint backing strict owner-bound FK on graduate_private_profiles
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_graduate_profiles_id_user_id' AND conrelid = 'public.graduate_profiles'::regclass
  ) THEN
    ALTER TABLE public.graduate_profiles
      ADD CONSTRAINT uq_graduate_profiles_id_user_id UNIQUE (id, user_id);
  END IF;
END $$;

-- Justified partial indexes for future CEDeC directory & employer matching filters.
-- Partial predicates avoid indexing NULL legacy rows and conserve Free-tier storage.
CREATE INDEX IF NOT EXISTS idx_graduate_profiles_academic_stage
  ON public.graduate_profiles (academic_stage)
  WHERE academic_stage IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_graduate_profiles_opportunity_preference
  ON public.graduate_profiles (opportunity_preference)
  WHERE opportunity_preference IS NOT NULL;

-- -----------------------------------------------------------------------------
-- SECTION 4: DEDICATED PRIVATE DATA BOUNDARY (public.graduate_private_profiles)
-- -----------------------------------------------------------------------------
-- Stores owner-private resume fields outside `graduate_profiles` so existing
-- `SELECT * FROM graduate_profiles` queries, employer previews, referral
-- enrichment, and CEDeC CSV exports can NEVER accidentally expose them.

CREATE TABLE IF NOT EXISTS public.graduate_private_profiles (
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
    CHECK (jsonb_typeof(professional_references) = 'array' AND jsonb_array_length(professional_references) <= 3),
  CONSTRAINT chk_gpp_profile_photo_path
    CHECK (
      profile_photo_path IS NULL
      OR (
        char_length(profile_photo_path) <= 255
        AND profile_photo_path !~* '^(https?:|data:|blob:|file:|/)'
        AND position('..' IN profile_photo_path) = 0
        AND position('\' IN profile_photo_path) = 0
        AND profile_photo_path ~ '^graduates/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$'
      )
    ),
  CONSTRAINT chk_gpp_resume_preferences_object
    CHECK (jsonb_typeof(resume_preferences) = 'object')
);

-- Enable Row Level Security explicitly with zero permissive public policies.
-- Application backend accesses this table exclusively via service_role after
-- enforcing custom JWT authentication and `existing.user_id === session.sub`.
ALTER TABLE public.graduate_private_profiles ENABLE ROW LEVEL SECURITY;

-- Strip any default/inherited privileges (including PG 17 MAINTAIN, TRUNCATE,
-- REFERENCES, TRIGGER) before granting minimal backend CRUD to service_role only.
REVOKE ALL ON TABLE public.graduate_private_profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.graduate_private_profiles TO service_role;

-- -----------------------------------------------------------------------------
-- SECTION 5: IN-TRANSACTION INTEGRITY ASSERTIONS (Rollback entire txn on failure)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_added_col_count INTEGER;
  v_priv_rls BOOLEAN;
BEGIN
  SELECT COUNT(*) INTO v_added_col_count
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'graduate_profiles'
    AND column_name IN (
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
    );

  IF v_added_col_count <> 15 THEN
    RAISE EXCEPTION 'Step 5B.2 integrity assertion failed: expected 15 new columns on graduate_profiles, found %.', v_added_col_count;
  END IF;

  SELECT c.relrowsecurity INTO v_priv_rls
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'graduate_private_profiles';

  IF v_priv_rls IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Step 5B.2 integrity assertion failed: RLS is not enabled on public.graduate_private_profiles.';
  END IF;

  IF has_table_privilege('anon', 'public.graduate_private_profiles', 'SELECT')
     OR has_table_privilege('authenticated', 'public.graduate_private_profiles', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.graduate_private_profiles', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.graduate_private_profiles', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.graduate_private_profiles', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.graduate_private_profiles', 'DELETE')
  THEN
    RAISE EXCEPTION 'Step 5B.2 integrity assertion failed: unexpected privilege state on public.graduate_private_profiles.';
  END IF;

  IF has_table_privilege('service_role', 'public.graduate_private_profiles', 'TRUNCATE')
     OR has_table_privilege('service_role', 'public.graduate_private_profiles', 'REFERENCES')
     OR has_table_privilege('service_role', 'public.graduate_private_profiles', 'TRIGGER')
  THEN
    RAISE EXCEPTION 'Step 5B.2 integrity assertion failed: service_role retains excess DDL/maintenance privileges on public.graduate_private_profiles.';
  END IF;

  IF current_setting('server_version_num')::INTEGER >= 170000 THEN
    IF has_table_privilege('service_role', 'public.graduate_private_profiles', 'MAINTAIN') THEN
      RAISE EXCEPTION 'Step 5B.2 integrity assertion failed: service_role retains MAINTAIN privilege on public.graduate_private_profiles.';
    END IF;
  END IF;
END $$;

COMMIT;
