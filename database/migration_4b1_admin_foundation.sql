-- ============================================================================
-- SaHARA Step 4B.1 — Safe Administrative, Account Approval & Institution
--                    Isolation Database Foundation Migration
-- ============================================================================
-- Target:      Existing live Supabase PostgreSQL database (SaHARA MVP 2.0)
-- Execution:   MANUAL ONLY after independent review & passing
--              database/preflight_step_4b1.sql + taking a database backup.
--
-- Strict Safety Guarantees:
--   - Additive and non-destructive: NO DROP TABLE, NO TRUNCATE, NO bulk DELETE.
--   - Preserves all existing records, columns, data types, password hashes,
--     roles, company verification decisions, and Supabase event triggers
--     (including ensure_rls / public.rls_auto_enable).
--   - Does NOT create any Super Admin account, default password, or fictional
--     institutions, and does NOT auto-assign existing users or graduates to UMS.
--   - Fails fast via precondition checks if live database state diverges from
--     verified assumptions (never silently ignores incompatible existing tables).
--   - Backward compatible with the currently published SaHARA backend.
-- ============================================================================

BEGIN;

-- Guard against indefinite blocking under production traffic
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- ============================================================================
-- 0. FAIL-FAST PRECONDITION CHECKS
-- ============================================================================
DO $$
DECLARE
  v_missing_tables TEXT[];
  v_existing_new_tables TEXT[];
  v_existing_new_cols TEXT[];
  v_bad_roles BIGINT;
  v_orphan_company_refs BIGINT;
  v_dup_emails BIGINT;
  v_role_check_count INTEGER;
  v_other_rpc_overloads INTEGER;
BEGIN
  -- 0a. Verify all 5 core tables exist in public
  SELECT ARRAY(
    SELECT req.tbl
    FROM unnest(ARRAY[
      'users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands'
    ]) AS req(tbl)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.tables t
      WHERE t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
        AND t.table_name = req.tbl
    )
  ) INTO v_missing_tables;

  IF COALESCE(array_length(v_missing_tables, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: missing required core tables in public: %',
      array_to_string(v_missing_tables, ', ');
  END IF;

  -- 0b. Refuse to silently ignore pre-existing tables with proposed new names
  SELECT ARRAY(
    SELECT t.table_name
    FROM information_schema.tables t
    WHERE t.table_schema = 'public'
      AND t.table_name IN (
        'institutions',
        'account_requests',
        'institution_company_partnerships',
        'admin_audit_logs'
      )
    ORDER BY t.table_name
  ) INTO v_existing_new_tables;

  IF COALESCE(array_length(v_existing_new_tables, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: target table(s) already exist (%). Inspect before re-running.',
      array_to_string(v_existing_new_tables, ', ');
  END IF;

  -- 0c. Refuse to silently ignore pre-existing columns with proposed new names
  SELECT ARRAY(
    SELECT c.table_name || '.' || c.column_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND (
        (c.table_name = 'users' AND c.column_name IN (
          'account_status', 'session_version', 'institution_id', 'phone', 'job_title',
          'approved_at', 'approved_by', 'suspended_at', 'suspended_by', 'status_reason'
        ))
        OR (c.table_name = 'companies' AND c.column_name IN ('registration_number', 'website'))
        OR (c.table_name = 'referrals' AND c.column_name IN ('institution_id', 'referred_by_user_id'))
        OR (c.table_name = 'employer_demands' AND c.column_name IN ('institution_id'))
      )
    ORDER BY c.table_name, c.column_name
  ) INTO v_existing_new_cols;

  IF COALESCE(array_length(v_existing_new_cols, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: target column(s) already exist (%). Inspect before re-running.',
      array_to_string(v_existing_new_cols, ', ');
  END IF;

  -- 0d. Verify existing users.role values are valid
  SELECT COUNT(*) INTO v_bad_roles
  FROM public.users
  WHERE role NOT IN ('graduate', 'cedec_admin', 'employer', 'super_admin');

  IF v_bad_roles > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found % row(s) in public.users with unexpected role values.',
      v_bad_roles;
  END IF;

  -- 0e. Verify zero orphaned users.company_id references before adding FK
  SELECT COUNT(*) INTO v_orphan_company_refs
  FROM public.users u
  LEFT JOIN public.companies c ON c.id = u.company_id
  WHERE u.company_id IS NOT NULL
    AND c.id IS NULL;

  IF v_orphan_company_refs > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found % row(s) in public.users with company_id missing from public.companies.',
      v_orphan_company_refs;
  END IF;

  -- 0f. Verify zero duplicate normalized emails in public.users
  SELECT COUNT(*) INTO v_dup_emails
  FROM (
    SELECT LOWER(BTRIM(email)) AS norm_email
    FROM public.users
    GROUP BY LOWER(BTRIM(email))
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_emails > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found % duplicate case-insensitive email group(s) in public.users.',
      v_dup_emails;
  END IF;

  -- 0g. Verify exactly one existing single-column CHECK constraint on public.users.role
  SELECT COUNT(*) INTO v_role_check_count
  FROM pg_catalog.pg_constraint con
  JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  JOIN pg_catalog.pg_attribute att
    ON att.attrelid = cls.oid
   AND att.attnum = ANY(con.conkey)
  WHERE n.nspname = 'public'
    AND cls.relname = 'users'
    AND con.contype = 'c'
    AND att.attname = 'role'
    AND pg_catalog.array_length(con.conkey, 1) = 1;

  IF v_role_check_count <> 1 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: expected exactly 1 single-column CHECK constraint on public.users.role, found %.',
      v_role_check_count;
  END IF;

  -- 0h. Ensure no conflicting overload of public.register_graduate_atomic exists
  SELECT COUNT(*) INTO v_other_rpc_overloads
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'register_graduate_atomic'
    AND pg_catalog.pg_get_function_identity_arguments(p.oid) <> 'p_user jsonb, p_profile jsonb';

  IF v_other_rpc_overloads > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found conflicting overload(s) of public.register_graduate_atomic.';
  END IF;
END $$;

-- ============================================================================
-- 1. CREATE public.institutions
--    Supports universities, polytechnics, colleges, TVET institutes, etc.
--    Uses canonical institution_code + (official_name, location) uniqueness so
--    institution names alone are never assumed to be globally unique identifiers.
--    No fictional institutions or automatic UMS seed rows are inserted here.
-- ============================================================================
CREATE TABLE public.institutions (
  id TEXT PRIMARY KEY,
  institution_code TEXT NOT NULL CHECK (BTRIM(institution_code) <> '' AND LENGTH(BTRIM(institution_code)) <= 32),
  official_name TEXT NOT NULL CHECK (BTRIM(official_name) <> '' AND LENGTH(BTRIM(official_name)) <= 200),
  abbreviation TEXT NOT NULL DEFAULT '' CHECK (LENGTH(abbreviation) <= 32),
  institution_type TEXT NOT NULL CHECK (
    institution_type IN (
      'public_university',
      'private_university',
      'university_college',
      'polytechnic',
      'community_college',
      'vocational_college',
      'tvet_institute',
      'other'
    )
  ),
  official_website TEXT NOT NULL DEFAULT '' CHECK (LENGTH(official_website) <= 500),
  location TEXT NOT NULL DEFAULT '' CHECK (LENGTH(location) <= 150),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'pending_verification', 'suspended', 'archived')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. EXTEND public.users (Backward-Compatible Additive Columns & Constraints)
--    - Existing users remain account_status = 'active', session_version = 1.
--    - Existing passwords, hashes, roles, and records remain completely untouched.
--    - Does NOT auto-assign existing users to any institution.
--    - Does NOT create any super_admin account.
-- ============================================================================
ALTER TABLE public.users
  ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN institution_id TEXT,
  ADD COLUMN phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN job_title TEXT NOT NULL DEFAULT '',
  ADD COLUMN approved_at TIMESTAMPTZ,
  ADD COLUMN approved_by TEXT,
  ADD COLUMN suspended_at TIMESTAMPTZ,
  ADD COLUMN suspended_by TEXT,
  ADD COLUMN status_reason TEXT NOT NULL DEFAULT '';

-- Replace the single-column users.role CHECK constraint safely (discovered by catalog)
DO $$
DECLARE
  v_old_role_conname TEXT;
BEGIN
  SELECT con.conname INTO v_old_role_conname
  FROM pg_catalog.pg_constraint con
  JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  JOIN pg_catalog.pg_attribute att
    ON att.attrelid = cls.oid
   AND att.attnum = ANY(con.conkey)
  WHERE n.nspname = 'public'
    AND cls.relname = 'users'
    AND con.contype = 'c'
    AND att.attname = 'role'
    AND pg_catalog.array_length(con.conkey, 1) = 1;

  EXECUTE format(
    'ALTER TABLE public.users DROP CONSTRAINT %I',
    v_old_role_conname
  );
END $$;

ALTER TABLE public.users
  ADD CONSTRAINT chk_users_role
    CHECK (role IN ('graduate', 'cedec_admin', 'employer', 'super_admin')),
  ADD CONSTRAINT chk_users_account_status
    CHECK (account_status IN ('active', 'suspended')),
  ADD CONSTRAINT chk_users_session_version
    CHECK (session_version >= 1),
  ADD CONSTRAINT chk_users_super_admin_unscoped
    CHECK (role <> 'super_admin' OR (company_id IS NULL AND institution_id IS NULL)),
  ADD CONSTRAINT fk_users_institution_id
    FOREIGN KEY (institution_id) REFERENCES public.institutions(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_users_approved_by
    FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_users_suspended_by
    FOREIGN KEY (suspended_by) REFERENCES public.users(id) ON DELETE RESTRICT;

-- Add users.company_id -> companies.id FK as NOT VALID inside transaction
-- (short metadata lock), then VALIDATE immediately after COMMIT with
-- lightweight SHARE UPDATE EXCLUSIVE lock. Precondition 0e already verified 0 orphans.
ALTER TABLE public.users
  ADD CONSTRAINT fk_users_company_id
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT NOT VALID;

-- ============================================================================
-- 3. EXTEND public.companies (Optional Additive Organisation Fields Only)
--    Preserves all existing verification_status, loi_reference, background_checked,
--    and review records unchanged.
-- ============================================================================
ALTER TABLE public.companies
  ADD COLUMN registration_number TEXT NOT NULL DEFAULT '' CHECK (LENGTH(registration_number) <= 64),
  ADD COLUMN website TEXT NOT NULL DEFAULT '' CHECK (LENGTH(website) <= 500);

-- ============================================================================
-- 4. CREATE public.institution_company_partnerships
--    Institution-specific LOI & background verification between an institution
--    and a company. Strictly separate from platform-level employer account approval.
--    Does NOT auto-copy legacy companies.verification_status into partnerships.
-- ============================================================================
CREATE TABLE public.institution_company_partnerships (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES public.institutions(id) ON DELETE RESTRICT,
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    verification_status IN ('pending', 'verified', 'revoked')
  ),
  loi_reference TEXT NOT NULL DEFAULT '' CHECK (LENGTH(loi_reference) <= 120),
  background_checked BOOLEAN NOT NULL DEFAULT FALSE,
  safety_scope_notes TEXT NOT NULL DEFAULT '' CHECK (LENGTH(safety_scope_notes) <= 2000),
  reviewed_by_user_id TEXT REFERENCES public.users(id) ON DELETE RESTRICT,
  reviewed_by_name TEXT NOT NULL DEFAULT '' CHECK (LENGTH(reviewed_by_name) <= 200),
  reviewed_at TIMESTAMPTZ,
  revocation_reason TEXT NOT NULL DEFAULT '' CHECK (LENGTH(revocation_reason) <= 1000),
  revoked_at TIMESTAMPTZ,
  revoked_by_user_id TEXT REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_institution_company_partnership UNIQUE (institution_id, company_id),
  CONSTRAINT chk_partnership_verified_requirements CHECK (
    verification_status <> 'verified'
    OR (background_checked = TRUE AND LENGTH(BTRIM(loi_reference)) >= 4)
  ),
  CONSTRAINT chk_partnership_revoked_reason CHECK (
    verification_status <> 'revoked'
    OR BTRIM(revocation_reason) <> ''
  )
);

-- ============================================================================
-- 5. EXTEND public.referrals & public.employer_demands FOR INSTITUTION ISOLATION
--    - Nullable institution_id preserves all existing legacy records (NULL)
--      and keeps full compatibility with the currently deployed backend.
--    - Composite MATCH SIMPLE FKs ensure that whenever institution_id IS NOT NULL,
--      a matching institution_company_partnerships row MUST exist.
--    - graduate_profiles.institution free-text column is preserved untouched;
--      verified graduate institution membership lives solely on users.institution_id
--      (via graduate_profiles.user_id 1:1 FK) to avoid conflicting duplicates.
-- ============================================================================
ALTER TABLE public.referrals
  ADD COLUMN institution_id TEXT,
  ADD COLUMN referred_by_user_id TEXT;

ALTER TABLE public.referrals
  ADD CONSTRAINT fk_referrals_institution_id
    FOREIGN KEY (institution_id) REFERENCES public.institutions(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_referrals_referred_by_user_id
    FOREIGN KEY (referred_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_referrals_partnership
    FOREIGN KEY (institution_id, company_id)
    REFERENCES public.institution_company_partnerships(institution_id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE public.employer_demands
  ADD COLUMN institution_id TEXT;

ALTER TABLE public.employer_demands
  ADD CONSTRAINT fk_employer_demands_institution_id
    FOREIGN KEY (institution_id) REFERENCES public.institutions(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_employer_demands_partnership
    FOREIGN KEY (institution_id, company_id)
    REFERENCES public.institution_company_partnerships(institution_id, company_id)
    ON DELETE RESTRICT;

-- ============================================================================
-- 6. CREATE public.account_requests
--    Manual KiNaTECH Super Admin approval queue for cedec_admin and employer
--    registration requests.
--    - Strictly blocks super_admin and graduate roles.
--    - Requires scrypt password hash while pending; enforces password_hash IS NULL
--      once approved or rejected (guaranteed scrubbing at the database level).
--    - Prevents duplicate pending requests for the same normalized email via
--      partial unique index uq_account_requests_pending_email.
--    - Final atomic approval RPC is intentionally deferred until Step 4B.2
--      backend contract review.
-- ============================================================================
CREATE TABLE public.account_requests (
  id TEXT PRIMARY KEY,
  requested_role TEXT NOT NULL CHECK (requested_role IN ('cedec_admin', 'employer')),
  applicant_name TEXT NOT NULL CHECK (BTRIM(applicant_name) <> '' AND LENGTH(BTRIM(applicant_name)) <= 200),
  email TEXT NOT NULL CHECK (BTRIM(email) <> '' AND LENGTH(BTRIM(email)) <= 320),
  normalized_email TEXT NOT NULL CHECK (
    BTRIM(normalized_email) <> ''
    AND normalized_email = LOWER(BTRIM(email))
  ),
  password_hash TEXT,
  contact_phone TEXT NOT NULL DEFAULT '' CHECK (LENGTH(contact_phone) <= 40),
  job_designation TEXT NOT NULL DEFAULT '' CHECK (LENGTH(job_designation) <= 150),
  pdpa_consent BOOLEAN NOT NULL DEFAULT FALSE,
  pdpa_consent_at TIMESTAMPTZ,
  requested_institution_id TEXT REFERENCES public.institutions(id) ON DELETE RESTRICT,
  requested_company_id TEXT REFERENCES public.companies(id) ON DELETE RESTRICT,
  organisation_name TEXT NOT NULL CHECK (BTRIM(organisation_name) <> '' AND LENGTH(BTRIM(organisation_name)) <= 200),
  organisation_type TEXT NOT NULL DEFAULT '' CHECK (LENGTH(organisation_type) <= 100),
  organisation_registration_number TEXT NOT NULL DEFAULT '' CHECK (LENGTH(organisation_registration_number) <= 64),
  organisation_location TEXT NOT NULL DEFAULT '' CHECK (LENGTH(organisation_location) <= 150),
  organisation_website TEXT NOT NULL DEFAULT '' CHECK (LENGTH(organisation_website) <= 500),
  applicant_notes TEXT NOT NULL DEFAULT '' CHECK (LENGTH(applicant_notes) <= 2000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT REFERENCES public.users(id) ON DELETE RESTRICT,
  decision_reason TEXT NOT NULL DEFAULT '' CHECK (LENGTH(decision_reason) <= 1000),
  approved_user_id TEXT UNIQUE REFERENCES public.users(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_account_requests_pdpa_consent CHECK (pdpa_consent = TRUE),
  CONSTRAINT chk_account_requests_password_lifecycle CHECK (
    (status = 'pending' AND password_hash IS NOT NULL AND password_hash ~ '^scrypt:[0-9a-fA-F]{16,128}:[0-9a-fA-F]{64,256}$')
    OR (status IN ('approved', 'rejected') AND password_hash IS NULL)
  ),
  CONSTRAINT chk_account_requests_review_fields CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL AND approved_user_id IS NULL)
    OR (status = 'approved' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND approved_user_id IS NOT NULL)
    OR (status = 'rejected' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND approved_user_id IS NULL AND BTRIM(decision_reason) <> '')
  ),
  CONSTRAINT chk_account_requests_role_org_refs CHECK (
    (requested_role = 'cedec_admin' AND requested_company_id IS NULL)
    OR (requested_role = 'employer' AND requested_institution_id IS NULL)
  )
);

-- ============================================================================
-- 7. CREATE public.admin_audit_logs (Application-Level Append-Only)
--    - Stores only sanitized decision reasons and minimal safe metadata.
--    - Rejects common sensitive keys at the CHECK constraint layer.
--    - service_role receives SELECT + INSERT ONLY (no UPDATE, DELETE, TRUNCATE).
-- ============================================================================
CREATE TABLE public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL CHECK (action_type ~ '^[a-z][a-z0-9_]{2,63}$'),
  target_entity_type TEXT NOT NULL CHECK (
    target_entity_type IN (
      'user',
      'account_request',
      'institution',
      'company',
      'institution_company_partnership'
    )
  ),
  target_entity_id TEXT NOT NULL CHECK (BTRIM(target_entity_id) <> ''),
  action_reason TEXT NOT NULL DEFAULT '' CHECK (LENGTH(action_reason) <= 1000),
  safe_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(safe_metadata) = 'object'
    AND NOT (
      safe_metadata ?| ARRAY[
        'password',
        'password_hash',
        'token',
        'session_token',
        'jwt',
        'secret',
        'api_key',
        'resume',
        'portfolio_url'
      ]
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 8. RESTORE MISSING REPOSITORY INDEXES & ADD STEP 4B.1 INDEXES
--    Non-redundant with existing PK and UNIQUE constraint indexes.
-- ============================================================================
-- 8a. Restore the 7 repository indexes confirmed missing from live DB
CREATE INDEX IF NOT EXISTS idx_users_role
  ON public.users (role);

CREATE INDEX IF NOT EXISTS idx_users_company_id
  ON public.users (company_id);

CREATE INDEX IF NOT EXISTS idx_companies_verification_status
  ON public.companies (verification_status);

CREATE INDEX IF NOT EXISTS idx_graduate_profiles_updated_at
  ON public.graduate_profiles (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_referrals_graduate_id
  ON public.referrals (graduate_id);

CREATE INDEX IF NOT EXISTS idx_referrals_company_id
  ON public.referrals (company_id);

CREATE INDEX IF NOT EXISTS idx_employer_demands_company_id
  ON public.employer_demands (company_id);

-- 8b. New indexes for users, companies, institutions, requests, partnerships & audit logs
CREATE UNIQUE INDEX uq_users_normalized_email
  ON public.users (LOWER(BTRIM(email)));

CREATE INDEX idx_users_account_status
  ON public.users (account_status);

CREATE INDEX idx_users_institution_id
  ON public.users (institution_id)
  WHERE institution_id IS NOT NULL;

CREATE UNIQUE INDEX uq_companies_registration_number
  ON public.companies (UPPER(BTRIM(registration_number)))
  WHERE BTRIM(registration_number) <> '';

CREATE UNIQUE INDEX uq_institutions_code
  ON public.institutions (UPPER(BTRIM(institution_code)));

CREATE UNIQUE INDEX uq_institutions_name_location
  ON public.institutions (LOWER(BTRIM(official_name)), LOWER(BTRIM(location)));

CREATE INDEX idx_institutions_status
  ON public.institutions (status);

CREATE UNIQUE INDEX uq_account_requests_pending_email
  ON public.account_requests (normalized_email)
  WHERE status = 'pending';

CREATE INDEX idx_account_requests_queue
  ON public.account_requests (status, requested_role, submitted_at DESC);

CREATE INDEX idx_account_requests_reviewed_by
  ON public.account_requests (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

CREATE INDEX idx_partnerships_company_status
  ON public.institution_company_partnerships (company_id, verification_status);

CREATE INDEX idx_partnerships_institution_status
  ON public.institution_company_partnerships (institution_id, verification_status);

CREATE INDEX idx_referrals_institution_id
  ON public.referrals (institution_id)
  WHERE institution_id IS NOT NULL;

CREATE INDEX idx_employer_demands_institution_id
  ON public.employer_demands (institution_id)
  WHERE institution_id IS NOT NULL;

CREATE INDEX idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX idx_admin_audit_logs_actor
  ON public.admin_audit_logs (actor_user_id, created_at DESC);

CREATE INDEX idx_admin_audit_logs_target
  ON public.admin_audit_logs (target_entity_type, target_entity_id, created_at DESC);

-- ============================================================================
-- 9. ROW LEVEL SECURITY (EXPLICIT ON ALL 9 TABLES; NO PUBLIC POLICIES)
--    Preserves existing Supabase event triggers (including ensure_rls) untouched.
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employer_demands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_company_partnerships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 10. LEAST-PRIVILEGE GRANTS & TARGETED REVOCATIONS
--     - Strips unnecessary TRUNCATE, REFERENCES, TRIGGER from anon, authenticated,
--       PUBLIC, and service_role across all application tables.
--     - Preserves postgres administrative owner privileges untouched.
--     - Grants SELECT, INSERT, UPDATE, DELETE to service_role on 8 operational tables.
--     - Grants SELECT, INSERT ONLY to service_role on public.admin_audit_logs.
--     - Does not alter Supabase-managed schemas, extensions, or system roles.
-- ============================================================================
GRANT USAGE ON SCHEMA public TO service_role;

-- Revoke all privileges (including TRUNCATE, REFERENCES, TRIGGER, and PG17 MAINTAIN)
-- from PUBLIC, anon, authenticated, and service_role inside this transaction,
-- then immediately grant strictly required privileges back to service_role.
-- Because this runs inside BEGIN...COMMIT, service_role never experiences a gap.
REVOKE ALL PRIVILEGES ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands,
  public.institutions,
  public.account_requests,
  public.institution_company_partnerships,
  public.admin_audit_logs
FROM PUBLIC, anon, authenticated, service_role;

-- Grant strictly required DML privileges to backend service_role on 8 operational tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.companies,
  public.graduate_profiles,
  public.referrals,
  public.employer_demands,
  public.institutions,
  public.account_requests,
  public.institution_company_partnerships
TO service_role;

-- Append-only privileges for service_role on administrative audit logs (no UPDATE/DELETE/TRUNCATE)
GRANT SELECT, INSERT ON TABLE public.admin_audit_logs TO service_role;

-- ============================================================================
-- 11. RESTORE public.register_graduate_atomic(JSONB, JSONB)
--     - Confirmed required by src/server/db.ts (registerGraduateAtomically).
--     - Preserves exact signature and JSONB response contract.
--     - SECURITY INVOKER with pinned search_path = pg_catalog and explicitly
--       qualified public.* table references.
--     - Strictly limited to role = 'graduate'; sets account_status = 'active',
--       session_version = 1, company_id = NULL, institution_id = NULL.
--     - Executable ONLY by service_role (and database owner).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.register_graduate_atomic(
  p_user JSONB,
  p_profile JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_profile public.graduate_profiles%ROWTYPE;
  v_user_id TEXT;
  v_user_email TEXT;
  v_password_hash TEXT;
  v_full_name TEXT;
  v_profile_id TEXT;
  v_profile_email TEXT;
BEGIN
  IF COALESCE(p_user->>'role', '') <> 'graduate' THEN
    RAISE EXCEPTION 'Only graduate accounts may be registered through register_graduate_atomic.'
      USING ERRCODE = '42501';
  END IF;

  v_user_id := NULLIF(BTRIM(COALESCE(p_user->>'id', '')), '');
  v_user_email := NULLIF(LOWER(BTRIM(COALESCE(p_user->>'email', ''))), '');
  v_password_hash := COALESCE(p_user->>'password_hash', '');
  v_full_name := NULLIF(BTRIM(COALESCE(p_user->>'full_name', '')), '');
  v_profile_id := NULLIF(BTRIM(COALESCE(p_profile->>'id', '')), '');
  v_profile_email := COALESCE(NULLIF(LOWER(BTRIM(COALESCE(p_profile->>'email', ''))), ''), v_user_email);

  IF v_user_id IS NULL OR v_user_email IS NULL OR v_full_name IS NULL OR v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Required graduate registration fields are missing.'
      USING ERRCODE = '22023';
  END IF;

  IF v_password_hash !~ '^scrypt:[0-9a-fA-F]{16,128}:[0-9a-fA-F]{64,256}$' THEN
    RAISE EXCEPTION 'Password must be pre-hashed with scrypt before persistence.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.users (
    id,
    email,
    password_hash,
    full_name,
    role,
    company_id,
    institution_id,
    account_status,
    session_version,
    pdpa_consent,
    pdpa_consent_at,
    created_at
  )
  VALUES (
    v_user_id,
    v_user_email,
    v_password_hash,
    v_full_name,
    'graduate',
    NULL,
    NULL,
    'active',
    1,
    COALESCE((p_user->>'pdpa_consent')::BOOLEAN, FALSE),
    NULLIF(p_user->>'pdpa_consent_at', '')::TIMESTAMPTZ,
    COALESCE(NULLIF(p_user->>'created_at', '')::TIMESTAMPTZ, NOW())
  )
  RETURNING * INTO v_user;

  INSERT INTO public.graduate_profiles (
    id,
    user_id,
    full_name,
    email,
    phone,
    institution,
    faculty,
    qualification_level,
    programme,
    graduation_year,
    transcript_status,
    technical_skills,
    practical_skills,
    soft_skills,
    fyp_title,
    fyp_summary,
    fyp_not_applicable,
    internship_org,
    internship_role,
    internship_summary,
    internship_not_applicable,
    certifications,
    employment_status,
    employment_status_updated_at,
    preferred_field,
    preferred_location,
    availability,
    experience_years,
    expected_salary_rm,
    languages,
    portfolio_url,
    career_summary,
    account_consent,
    employer_preview_consent,
    completion_score,
    updated_at
  )
  VALUES (
    v_profile_id,
    v_user.id,
    COALESCE(NULLIF(BTRIM(COALESCE(p_profile->>'full_name', '')), ''), v_user.full_name),
    v_profile_email,
    COALESCE(p_profile->>'phone', ''),
    COALESCE(p_profile->>'institution', ''),
    COALESCE(p_profile->>'faculty', ''),
    COALESCE(p_profile->>'qualification_level', ''),
    COALESCE(p_profile->>'programme', ''),
    NULLIF(p_profile->>'graduation_year', '')::INTEGER,
    COALESCE(p_profile->>'transcript_status', ''),
    COALESCE(p_profile->'technical_skills', '[]'::jsonb),
    COALESCE(p_profile->'practical_skills', '[]'::jsonb),
    COALESCE(p_profile->'soft_skills', '[]'::jsonb),
    COALESCE(p_profile->>'fyp_title', ''),
    COALESCE(p_profile->>'fyp_summary', ''),
    COALESCE((p_profile->>'fyp_not_applicable')::BOOLEAN, FALSE),
    COALESCE(p_profile->>'internship_org', ''),
    COALESCE(p_profile->>'internship_role', ''),
    COALESCE(p_profile->>'internship_summary', ''),
    COALESCE((p_profile->>'internship_not_applicable')::BOOLEAN, FALSE),
    COALESCE(p_profile->'certifications', '[]'::jsonb),
    COALESCE(p_profile->>'employment_status', ''),
    NULLIF(p_profile->>'employment_status_updated_at', '')::TIMESTAMPTZ,
    COALESCE(p_profile->>'preferred_field', ''),
    COALESCE(p_profile->>'preferred_location', ''),
    COALESCE(p_profile->>'availability', ''),
    COALESCE(p_profile->>'experience_years', ''),
    NULLIF(p_profile->>'expected_salary_rm', '')::INTEGER,
    COALESCE(p_profile->'languages', '[]'::jsonb),
    COALESCE(p_profile->>'portfolio_url', ''),
    COALESCE(p_profile->>'career_summary', ''),
    COALESCE((p_profile->>'account_consent')::BOOLEAN, FALSE),
    COALESCE((p_profile->>'employer_preview_consent')::BOOLEAN, FALSE),
    COALESCE(NULLIF(p_profile->>'completion_score', '')::INTEGER, 0),
    COALESCE(NULLIF(p_profile->>'updated_at', '')::TIMESTAMPTZ, NOW())
  )
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'user', to_jsonb(v_user) - 'password_hash',
    'profile', to_jsonb(v_profile)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) TO service_role;

COMMIT;

-- ============================================================================
-- 12. POST-COMMIT LIGHTWEIGHT CONSTRAINT VALIDATION
--     VALIDATE CONSTRAINT acquires SHARE UPDATE EXCLUSIVE on public.users and
--     ROW SHARE on public.companies (allows concurrent reads & writes).
-- ============================================================================
SET statement_timeout = '30s';
ALTER TABLE public.users VALIDATE CONSTRAINT fk_users_company_id;
RESET statement_timeout;
