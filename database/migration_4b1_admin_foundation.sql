-- ============================================================================
-- SaHARA Step 4B.1 — Safe Administrative, Account Approval & Institution
--                    Isolation Database Foundation Migration (Revised 4B.1B)
-- ============================================================================
-- Target:      Existing live Supabase PostgreSQL database (SaHARA MVP 2.0)
-- Execution:   MANUAL ONLY after independent review, passing
--              database/preflight_step_4b1.sql, taking & verifying a logical
--              backup, and entering a low-traffic maintenance window.
--
-- Transaction Strategy (M-003):
--   Single all-or-nothing transaction (BEGIN ... COMMIT). Every schema change,
--   validated foreign key (including fk_users_company_id), index restoration,
--   privilege update, RPC installation, and mandatory security/privilege
--   assertion executes BEFORE COMMIT. Any precondition or post-DDL assertion
--   failure rolls back the entire transaction cleanly with zero partial state.
--
-- Strict Safety Guarantees:
--   - Additive and non-destructive: NO DROP TABLE, NO TRUNCATE, NO bulk DELETE.
--   - Preserves all existing records, columns, data types, password hashes,
--     roles, company verification decisions, and Supabase event triggers
--     (including ensure_rls / public.rls_auto_enable).
--   - Never auto-drops or replaces existing indexes, never silently overwrites
--     existing functions, never modifies Supabase-managed role memberships, and
--     never inserts fictional records or Super Admin accounts.
-- ============================================================================

BEGIN;

-- Guard against indefinite lock waits or runaway statements during maintenance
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
  v_existing_super_admins BIGINT;
  v_orphan_company_refs BIGINT;
  v_dup_emails BIGINT;
  v_role_check_count INTEGER;
  v_role_check_def TEXT;
  v_existing_rpc_count INTEGER;
  v_invalid_idx_names TEXT[];
  v_existing_new_idx_names TEXT[];
  v_explicit_col_acl_count BIGINT;
  v_idx_rec RECORD;
  v_same_name_rec RECORD;
  v_equiv_idx_name TEXT;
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

  -- 0d. Verify existing users.role values strictly belong to the expected 3 legacy roles
  --     and confirm zero unexpected super_admin accounts exist pre-migration
  SELECT COUNT(*) INTO v_bad_roles
  FROM public.users
  WHERE role NOT IN ('graduate', 'cedec_admin', 'employer');

  IF v_bad_roles > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found % row(s) in public.users outside legacy roles (graduate, cedec_admin, employer).',
      v_bad_roles;
  END IF;

  SELECT COUNT(*) INTO v_existing_super_admins
  FROM public.users
  WHERE role = 'super_admin';

  IF v_existing_super_admins > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found % unexpected existing super_admin account(s) prior to migration.',
      v_existing_super_admins;
  END IF;

  -- 0e. Verify zero orphaned users.company_id references before adding validated FK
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

  -- 0g. Verify existing public.users.role CHECK constraint is the exact expected
  --     3-role constraint ('graduate', 'cedec_admin', 'employer') before replacing it
  SELECT
    COUNT(*),
    MIN(pg_catalog.pg_get_constraintdef(con.oid))
  INTO v_role_check_count, v_role_check_def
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

  IF v_role_check_def IS NULL
     OR POSITION('''graduate''' IN v_role_check_def) = 0
     OR POSITION('''cedec_admin''' IN v_role_check_def) = 0
     OR POSITION('''employer''' IN v_role_check_def) = 0
     OR POSITION('''super_admin''' IN v_role_check_def) > 0
  THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: existing public.users.role CHECK constraint does not match expected 3-role definition: %',
      COALESCE(v_role_check_def, '(null)');
  END IF;

  -- 0h. Never silently overwrite an existing public.register_graduate_atomic function
  SELECT COUNT(*) INTO v_existing_rpc_count
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'register_graduate_atomic';

  IF v_existing_rpc_count > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: public.register_graduate_atomic already exists (% overload(s)). Inspect definition manually before applying migration.',
      v_existing_rpc_count;
  END IF;

  -- 0i. M-005 Index verification:
  --     1) Abort if any invalid/unready index exists in public
  SELECT ARRAY(
    SELECT tbl.relname || '.' || idx.relname
    FROM pg_catalog.pg_index i
    JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
    JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
    WHERE n.nspname = 'public'
      AND (NOT i.indisvalid OR NOT i.indisready)
    ORDER BY tbl.relname, idx.relname
  ) INTO v_invalid_idx_names;

  IF COALESCE(array_length(v_invalid_idx_names, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: found invalid or unready index(es) in public: %',
      array_to_string(v_invalid_idx_names, ', ');
  END IF;

  --     2) Abort if any proposed NEW index name already exists in public
  SELECT ARRAY(
    SELECT indexname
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
    ORDER BY indexname
  ) INTO v_existing_new_idx_names;

  IF COALESCE(array_length(v_existing_new_idx_names, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed: proposed new index name(s) already exist (%). Inspect before re-running.',
      array_to_string(v_existing_new_idx_names, ', ');
  END IF;

  --     3) Verify all 7 restored repository indexes:
  --        - If same-named index exists: must match exact table, btree, non-unique,
  --          non-partial, valid/ready, and exact key/order (never auto-dropped).
  --        - If same-named index is missing: abort if a differently-named equivalent
  --          index already exists (prevents redundant indexes).
  FOR v_idx_rec IN
    SELECT *
    FROM (VALUES
      ('idx_users_role',                    'users',             '(role)'),
      ('idx_users_company_id',              'users',             '(company_id)'),
      ('idx_companies_verification_status', 'companies',         '(verification_status)'),
      ('idx_graduate_profiles_updated_at',  'graduate_profiles', '(updated_at DESC)'),
      ('idx_referrals_graduate_id',         'referrals',         '(graduate_id)'),
      ('idx_referrals_company_id',          'referrals',         '(company_id)'),
      ('idx_employer_demands_company_id',   'employer_demands',  '(company_id)')
    ) AS t(index_name, expected_table, expected_key_spec)
  LOOP
    SELECT
      tbl.relname AS table_name,
      am.amname AS access_method,
      i.indisunique AS is_unique,
      i.indisvalid AS is_valid,
      i.indisready AS is_ready,
      i.indpred IS NOT NULL AS has_predicate,
      pg_catalog.pg_get_indexdef(i.indexrelid) AS index_def
    INTO v_same_name_rec
    FROM pg_catalog.pg_index i
    JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
    JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
    JOIN pg_catalog.pg_am am ON am.oid = idx.relam
    WHERE n.nspname = 'public'
      AND idx.relname = v_idx_rec.index_name;

    IF FOUND THEN
      IF v_same_name_rec.table_name <> v_idx_rec.expected_table
         OR v_same_name_rec.access_method <> 'btree'
         OR v_same_name_rec.is_unique <> FALSE
         OR v_same_name_rec.has_predicate <> FALSE
         OR v_same_name_rec.is_valid <> TRUE
         OR v_same_name_rec.is_ready <> TRUE
         OR v_same_name_rec.index_def NOT LIKE (
              '% ON public.' || v_idx_rec.expected_table || ' USING btree ' || v_idx_rec.expected_key_spec
            )
      THEN
        RAISE EXCEPTION
          'Step 4B.1 precondition failed (M-005): existing index "%" does not match expected definition on public.% USING btree %. Actual: %',
          v_idx_rec.index_name,
          v_idx_rec.expected_table,
          v_idx_rec.expected_key_spec,
          v_same_name_rec.index_def;
      END IF;
    ELSE
      SELECT idx.relname INTO v_equiv_idx_name
      FROM pg_catalog.pg_index i
      JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
      JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
      JOIN pg_catalog.pg_am am ON am.oid = idx.relam
      WHERE n.nspname = 'public'
        AND tbl.relname = v_idx_rec.expected_table
        AND am.amname = 'btree'
        AND i.indpred IS NULL
        AND i.indisvalid = TRUE
        AND i.indisready = TRUE
        AND pg_catalog.pg_get_indexdef(i.indexrelid) LIKE (
              '% ON public.' || v_idx_rec.expected_table || ' USING btree ' || v_idx_rec.expected_key_spec
            )
      LIMIT 1;

      IF v_equiv_idx_name IS NOT NULL THEN
        RAISE EXCEPTION
          'Step 4B.1 precondition failed (M-005): equivalent index "%" already exists on public.% USING btree %, making restoration of "%" redundant. Review manually.',
          v_equiv_idx_name,
          v_idx_rec.expected_table,
          v_idx_rec.expected_key_spec,
          v_idx_rec.index_name;
      END IF;
    END IF;
  END LOOP;

  -- 0j. M-006/M-009: Fail fast if unexpected explicit column-level ACL grants exist
  --     on any of the 5 core tables (inspect with preflight Query 12 first)
  SELECT COUNT(*) INTO v_explicit_col_acl_count
  FROM pg_catalog.pg_attribute att
  JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  WHERE n.nspname = 'public'
    AND cls.relname IN ('users', 'companies', 'graduate_profiles', 'referrals', 'employer_demands')
    AND att.attnum > 0
    AND NOT att.attisdropped
    AND att.attacl IS NOT NULL;

  IF v_explicit_col_acl_count > 0 THEN
    RAISE EXCEPTION
      'Step 4B.1 precondition failed (M-006/M-009): found % column(s) with explicit column-level ACL grants on existing core tables. Inspect via preflight_step_4b1.sql Query 12 and resolve explicitly before migrating.',
      v_explicit_col_acl_count;
  END IF;
END $$;

-- ============================================================================
-- 1. CREATE public.institutions
--    Supports universities, polytechnics, colleges, TVET institutes, etc.
--    Uses canonical institution_code + (official_name, location) uniqueness so
--    institution names alone are never assumed to be globally unique identifiers.
--    Zero fictional institutions or automatic UMS seed rows are inserted.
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
-- 2. EXTEND public.users (Backward-Compatible Additive Columns & Validated FKs)
--    - Existing users default to account_status = 'active', session_version = 1.
--    - Existing passwords, hashes, roles, and records remain completely untouched.
--    - Does NOT auto-assign existing users to any institution.
--    - Does NOT create any super_admin account.
--    - M-003: fk_users_company_id is created directly as a VALIDATED FK inside
--      this single transaction (acquires SHARE ROW EXCLUSIVE on users & companies
--      until COMMIT; Precondition 0e already confirmed zero orphaned rows).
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

-- Replace the verified 3-role CHECK constraint safely (discovered via catalog)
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
  ADD CONSTRAINT fk_users_company_id
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_users_institution_id
    FOREIGN KEY (institution_id) REFERENCES public.institutions(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_users_approved_by
    FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_users_suspended_by
    FOREIGN KEY (suspended_by) REFERENCES public.users(id) ON DELETE RESTRICT;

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
--    - users.institution_id is the single canonical verified institutional
--      association (graduate_profiles.institution free text is preserved untouched).
--    - Nullable institution_id preserves existing legacy referrals and demands.
--    - IMPORTANT (M-002): The composite MATCH SIMPLE FKs below enforce ONLY that
--      an institution_company_partnerships row EXISTS when institution_id IS NOT NULL.
--      They do NOT verify partnership status (`verified`), active institution status,
--      background_checked = TRUE, valid LOI, or graduate/officer institution match.
--      All of those rules MUST be enforced server-side in Step 4B.2+ backend code
--      with fail-closed cross-institution isolation.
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
--    - M-008: Enforces exact SaHARA scrypt hash format produced by
--      src/server/security.ts hashPassword():
--      scrypt:<32 lowercase hex salt (16 bytes)>:<128 lowercase hex key (64 bytes)>
--      while pending, and enforces password_hash IS NULL once approved/rejected.
--    - M-010: Enforces pdpa_consent = TRUE AND pdpa_consent_at IS NOT NULL
--      (timestamp must be generated server-side by the backend upon consent).
--    - Final atomic approval RPC is intentionally deferred until Step 4B.2 review.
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
  pdpa_consent_at TIMESTAMPTZ NOT NULL,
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
  CONSTRAINT chk_account_requests_pdpa_consent CHECK (
    pdpa_consent = TRUE AND pdpa_consent_at IS NOT NULL
  ),
  CONSTRAINT chk_account_requests_password_lifecycle CHECK (
    (status = 'pending' AND password_hash IS NOT NULL AND password_hash ~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$')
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
--    - service_role receives SELECT + INSERT ONLY (no UPDATE, DELETE, TRUNCATE).
--    - NOTE (M-004): The safe_metadata CHECK constraint inspects TOP-LEVEL keys
--      only (`?|`). It is defense-in-depth and is NOT sufficient by itself to
--      guarantee nested objects or arbitrary request bodies contain no secrets
--      or PII. The Step 4B.2+ backend MUST enforce a strict metadata allowlist
--      and prohibit arbitrary request bodies, nested sensitive values, hashes,
--      tokens, API keys, and private graduate details (see STEP_4B1_MIGRATION_GUIDE.md).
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
-- 8. RESTORE VERIFIED MISSING REPOSITORY INDEXES & ADD STEP 4B.1 INDEXES
--    Precondition 0i already verified zero incompatible same-named indexes,
--    zero redundant equivalent indexes, and zero colliding new index names.
-- ============================================================================
-- 8a. Restore the 7 repository indexes (creates each only if absent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_users_role') THEN
    CREATE INDEX idx_users_role ON public.users (role);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_users_company_id') THEN
    CREATE INDEX idx_users_company_id ON public.users (company_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_companies_verification_status') THEN
    CREATE INDEX idx_companies_verification_status ON public.companies (verification_status);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_graduate_profiles_updated_at') THEN
    CREATE INDEX idx_graduate_profiles_updated_at ON public.graduate_profiles (updated_at DESC);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_referrals_graduate_id') THEN
    CREATE INDEX idx_referrals_graduate_id ON public.referrals (graduate_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_referrals_company_id') THEN
    CREATE INDEX idx_referrals_company_id ON public.referrals (company_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_employer_demands_company_id') THEN
    CREATE INDEX idx_employer_demands_company_id ON public.employer_demands (company_id);
  END IF;
END $$;

-- 8b. New non-redundant indexes for Step 4B.1 tables & columns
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
-- 9. ROW LEVEL SECURITY (EXPLICIT ON ALL 9 TABLES; ZERO PUBLIC POLICIES)
--    Preserves all existing Supabase event triggers (including ensure_rls).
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
--     - Runs inside BEGIN...COMMIT so service_role experiences zero gap.
--     - Strips all privileges (including TRUNCATE, REFERENCES, TRIGGER, and
--       PG17 MAINTAIN) from PUBLIC, anon, authenticated, and service_role,
--       then grants strictly minimal DML back to service_role.
--     - Preserves postgres administrative owner privileges and Supabase
--       system-managed schemas, extensions, and role memberships untouched.
-- ============================================================================
GRANT USAGE ON SCHEMA public TO service_role;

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

-- Append-only privileges for service_role on administrative audit logs
GRANT SELECT, INSERT ON TABLE public.admin_audit_logs TO service_role;

-- ============================================================================
-- 11. INSTALL public.register_graduate_atomic(JSONB, JSONB)
--     - Uses CREATE FUNCTION (not OR REPLACE) after Precondition 0h verified no
--       existing overload exists (prevents silent overwrite).
--     - Preserves exact signature and JSONB response contract expected by
--       src/server/db.ts registerGraduateAtomically() (which merges the returned
--       user object without password_hash with the original StoredUser object).
--     - M-008: Enforces exact SaHARA scrypt format:
--       ^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$
--     - SECURITY INVOKER, search_path = pg_catalog, explicitly qualified public.*
--       table references, executable ONLY by service_role (and authorised DB admins).
-- ============================================================================
CREATE FUNCTION public.register_graduate_atomic(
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

  IF v_password_hash !~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$' THEN
    RAISE EXCEPTION 'Password must be pre-hashed with SaHARA scrypt format before persistence.'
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

-- ============================================================================
-- 12. MANDATORY IN-TRANSACTION SECURITY, INTEGRITY & PRIVILEGE ASSERTIONS
--     (M-006 / M-009 / Section 12)
--     If ANY security invariant fails (including inherited privileges, explicit
--     column ACL leaks, unvalidated constraints, disabled RLS, or unexpected
--     seed rows), this block raises an exception and rolls back the ENTIRE
--     migration before COMMIT.
-- ============================================================================
DO $$
DECLARE
  v_pg_ver INTEGER := current_setting('server_version_num')::INTEGER;
  v_all_tables TEXT[] := ARRAY[
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships',
    'admin_audit_logs'
  ];
  v_op_tables TEXT[] := ARRAY[
    'users',
    'companies',
    'graduate_profiles',
    'referrals',
    'employer_demands',
    'institutions',
    'account_requests',
    'institution_company_partnerships'
  ];
  v_tbl TEXT;
  v_role TEXT;
  v_count BIGINT;
  v_rpc_oid OID;
BEGIN
  -- 12a. All 9 tables must have RLS enabled
  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_class cls
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  WHERE n.nspname = 'public'
    AND cls.relname = ANY(v_all_tables)
    AND cls.relrowsecurity = TRUE;

  IF v_count <> 9 THEN
    RAISE EXCEPTION 'Step 4B.1 post-DDL assertion failed: expected 9 tables with RLS enabled, found %.', v_count;
  END IF;

  -- 12b. Zero RLS policies permitted on application tables
  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = ANY(v_all_tables);

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 post-DDL assertion failed: found % unexpected RLS policy/policies on application tables.', v_count;
  END IF;

  -- 12c. All constraints on all 9 tables must be VALIDATED
  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_constraint con
  JOIN pg_catalog.pg_class cls ON cls.oid = con.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  WHERE n.nspname = 'public'
    AND cls.relname = ANY(v_all_tables)
    AND NOT con.convalidated;

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 post-DDL assertion failed: found % unvalidated constraint(s).', v_count;
  END IF;

  -- 12d. All indexes on all 9 tables must be valid and ready
  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_index i
  JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = tbl.relnamespace
  WHERE n.nspname = 'public'
    AND tbl.relname = ANY(v_all_tables)
    AND (NOT i.indisvalid OR NOT i.indisready);

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 post-DDL assertion failed: found % invalid or unready index(es).', v_count;
  END IF;

  -- 12e. Effective table privilege assertions for public, anon, authenticated (ALL FALSE)
  FOREACH v_tbl IN ARRAY v_all_tables LOOP
    FOREACH v_role IN ARRAY ARRAY['public', 'anon', 'authenticated'] LOOP
      IF has_table_privilege(v_role, 'public.' || v_tbl, 'SELECT')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'INSERT')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'UPDATE')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'DELETE')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'TRUNCATE')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'REFERENCES')
         OR has_table_privilege(v_role, 'public.' || v_tbl, 'TRIGGER')
         OR (CASE WHEN v_pg_ver >= 170000 THEN has_table_privilege(v_role, 'public.' || v_tbl, 'MAINTAIN') ELSE FALSE END)
      THEN
        RAISE EXCEPTION
          'Step 4B.1 security assertion failed: role "%" still holds an effective table privilege on public.% (possible inherited role grant). Rolling back.',
          v_role, v_tbl;
      END IF;
    END LOOP;
  END LOOP;

  -- 12f. Effective table privilege assertions for service_role on 8 operational tables
  FOREACH v_tbl IN ARRAY v_op_tables LOOP
    IF NOT (
      has_table_privilege('service_role', 'public.' || v_tbl, 'SELECT')
      AND has_table_privilege('service_role', 'public.' || v_tbl, 'INSERT')
      AND has_table_privilege('service_role', 'public.' || v_tbl, 'UPDATE')
      AND has_table_privilege('service_role', 'public.' || v_tbl, 'DELETE')
    ) THEN
      RAISE EXCEPTION
        'Step 4B.1 privilege assertion failed: service_role is missing required DML privilege on public.%. Rolling back.',
        v_tbl;
    END IF;

    IF has_table_privilege('service_role', 'public.' || v_tbl, 'TRUNCATE')
       OR has_table_privilege('service_role', 'public.' || v_tbl, 'REFERENCES')
       OR has_table_privilege('service_role', 'public.' || v_tbl, 'TRIGGER')
       OR (CASE WHEN v_pg_ver >= 170000 THEN has_table_privilege('service_role', 'public.' || v_tbl, 'MAINTAIN') ELSE FALSE END)
    THEN
      RAISE EXCEPTION
        'Step 4B.1 security assertion failed: service_role retains excessive privilege (TRUNCATE/REFERENCES/TRIGGER/MAINTAIN) on public.%. Rolling back.',
        v_tbl;
    END IF;
  END LOOP;

  -- 12g. Append-only privilege assertions for service_role on public.admin_audit_logs
  IF NOT (
    has_table_privilege('service_role', 'public.admin_audit_logs', 'SELECT')
    AND has_table_privilege('service_role', 'public.admin_audit_logs', 'INSERT')
  ) THEN
    RAISE EXCEPTION
      'Step 4B.1 privilege assertion failed: service_role is missing SELECT or INSERT on public.admin_audit_logs. Rolling back.';
  END IF;

  IF has_table_privilege('service_role', 'public.admin_audit_logs', 'UPDATE')
     OR has_table_privilege('service_role', 'public.admin_audit_logs', 'DELETE')
     OR has_table_privilege('service_role', 'public.admin_audit_logs', 'TRUNCATE')
     OR has_table_privilege('service_role', 'public.admin_audit_logs', 'REFERENCES')
     OR has_table_privilege('service_role', 'public.admin_audit_logs', 'TRIGGER')
     OR (CASE WHEN v_pg_ver >= 170000 THEN has_table_privilege('service_role', 'public.admin_audit_logs', 'MAINTAIN') ELSE FALSE END)
  THEN
    RAISE EXCEPTION
      'Step 4B.1 security assertion failed: service_role holds forbidden write/admin privilege on public.admin_audit_logs. Rolling back.';
  END IF;

  -- 12h. Explicit column ACL and effective column-level privilege assertions
  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_attribute att
  JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  WHERE n.nspname = 'public'
    AND cls.relname = ANY(v_all_tables)
    AND att.attnum > 0
    AND NOT att.attisdropped
    AND att.attacl IS NOT NULL;

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 security assertion failed: found % unexpected explicit column-level ACL(s). Rolling back.', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_attribute att
  JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  CROSS JOIN (SELECT unnest(ARRAY['public', 'anon', 'authenticated']) AS role_name) r
  WHERE n.nspname = 'public'
    AND cls.relname = ANY(v_all_tables)
    AND att.attnum > 0
    AND NOT att.attisdropped
    AND (
      has_column_privilege(r.role_name, cls.oid, att.attnum, 'SELECT')
      OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'INSERT')
      OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'UPDATE')
      OR has_column_privilege(r.role_name, cls.oid, att.attnum, 'REFERENCES')
    );

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 security assertion failed: public/anon/authenticated holds effective column privilege(s) on % column(s). Rolling back.', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_catalog.pg_attribute att
  JOIN pg_catalog.pg_class cls ON cls.oid = att.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = cls.relnamespace
  WHERE n.nspname = 'public'
    AND cls.relname = 'admin_audit_logs'
    AND att.attnum > 0
    AND NOT att.attisdropped
    AND has_column_privilege('service_role', cls.oid, att.attnum, 'UPDATE');

  IF v_count > 0 THEN
    RAISE EXCEPTION 'Step 4B.1 security assertion failed: service_role holds effective column UPDATE on public.admin_audit_logs. Rolling back.';
  END IF;

  -- 12i. Function security assertions for public.register_graduate_atomic(JSONB, JSONB)
  SELECT p.oid INTO v_rpc_oid
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'register_graduate_atomic'
    AND pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_user jsonb, p_profile jsonb';

  IF v_rpc_oid IS NULL THEN
    RAISE EXCEPTION 'Step 4B.1 assertion failed: public.register_graduate_atomic(JSONB, JSONB) not found. Rolling back.';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid = v_rpc_oid AND prosecdef = TRUE) THEN
    RAISE EXCEPTION 'Step 4B.1 security assertion failed: register_graduate_atomic must be SECURITY INVOKER. Rolling back.';
  END IF;

  IF has_function_privilege('public', v_rpc_oid, 'EXECUTE')
     OR has_function_privilege('anon', v_rpc_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_rpc_oid, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_rpc_oid, 'EXECUTE')
  THEN
    RAISE EXCEPTION 'Step 4B.1 security assertion failed: unexpected EXECUTE privileges on public.register_graduate_atomic. Rolling back.';
  END IF;

  -- 12j. Zero unexpected super_admin or fictional seed rows inserted
  IF (SELECT COUNT(*) FROM public.users WHERE role = 'super_admin') > 0
     OR (SELECT COUNT(*) FROM public.institutions) > 0
     OR (SELECT COUNT(*) FROM public.account_requests) > 0
     OR (SELECT COUNT(*) FROM public.institution_company_partnerships) > 0
     OR (SELECT COUNT(*) FROM public.admin_audit_logs) > 0
  THEN
    RAISE EXCEPTION 'Step 4B.1 integrity assertion failed: unexpected administrative account or seed records detected. Rolling back.';
  END IF;
END $$;

COMMIT;
