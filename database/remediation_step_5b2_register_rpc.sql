-- =============================================================================
-- SaHARA — Step 5B.3b.1 OPTIONAL SEPARATE REMEDIATION: Restore Atomic Registration RPC
-- =============================================================================
-- STATUS: OPTIONAL PROPOSAL — DO NOT EXECUTE WITHOUT EXPLICIT OWNER APPROVAL
--
-- Background (Section 17, DB5-009 & Verified PG 17.12 Live Preflight):
--   The completed read-only live Supabase preflight (PostgreSQL 17.12) confirmed
--   that `public.register_graduate_atomic` remains absent from the hosted Supabase
--   database, even though it is defined in `database/schema.sql:127-257` and
--   `database/migration_2_0.sql:251-344`.
--   When absent, `src/server/db.ts:1023-1048` falls back to two HTTP calls with
--   compensating rollback; installing the RPC restores single-transaction
--   PostgreSQL atomicity without modifying active backend fallback code.
--
-- Safety guarantees:
--   - Kept strictly SEPARATE from `database/migration_5b2_profile_foundation.sql`.
--   - Run ONLY after `database/preflight_step_5b2.sql` (Check 13) confirms
--     `public.register_graduate_atomic` is absent.
--   - Aborts immediately if ANY `public.register_graduate_atomic` function already
--     exists (reporting its signature, security mode, and EXECUTE privileges) —
--     NEVER overwrites an existing live function.
--   - Uses `SECURITY INVOKER` (NEVER introduces `SECURITY DEFINER`).
--   - Explicitly sets `SET search_path = public` AND schema-qualifies all table
--     references (`public.users`, `public.graduate_profiles`).
--   - Preserves exact signature `(p_user JSONB, p_profile JSONB) RETURNS JSONB`,
--     graduate-only role enforcement, no role escalation (`role = 'graduate'`,
--     `company_id = NULL`), no mass assignment of protected fields, existing
--     scrypt password_hash persistence (redacted from return JSON), consent
--     fields, and full compatibility with both pre-5B.2 and post-5B.2 columns.
--   - Revokes EXECUTE from PUBLIC, anon, authenticated; grants EXECUTE ONLY to
--     `service_role` (without GRANT OPTION) and verifies effective privileges.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = public;

-- -----------------------------------------------------------------------------
-- SECTION 1: STRICT PRECONDITIONS (Abort safely if any function already exists)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_existing_summary TEXT;
  v_missing_tables TEXT[];
BEGIN
  SELECT ARRAY(
    SELECT req_tbl
    FROM unnest(ARRAY['users', 'graduate_profiles']) AS req_tbl
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = req_tbl AND c.relkind = 'r'
    )
  ) INTO v_missing_tables;

  IF array_length(v_missing_tables, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'RPC restoration aborted: missing required baseline table(s): %',
      array_to_string(v_missing_tables, ', ');
  END IF;

  SELECT string_agg(
    format(
      'public.%s(%s) RETURNS %s [secdef=%s, config=%s, default_acl=%s, acl=%s, public_exec=%s, anon_exec=%s, auth_exec=%s, service_exec=%s]',
      p.proname,
      pg_get_function_identity_arguments(p.oid),
      pg_get_function_result(p.oid),
      p.prosecdef,
      COALESCE(array_to_string(p.proconfig, ','), 'none'),
      (p.proacl IS NULL),
      COALESCE(p.proacl, acldefault('f', p.proowner))::TEXT,
      EXISTS (
        SELECT 1
        FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
        WHERE acl.grantee = 0
          AND acl.privilege_type = 'EXECUTE'
      ),
      has_function_privilege('anon', p.oid, 'EXECUTE'),
      has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      has_function_privilege('service_role', p.oid, 'EXECUTE')
    ),
    '; '
  ) INTO v_existing_summary
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'register_graduate_atomic';

  IF v_existing_summary IS NOT NULL THEN
    RAISE EXCEPTION 'RPC restoration aborted: public.register_graduate_atomic already exists (%). Inspect its live definition and privileges before making any change; never overwrite automatically.',
      v_existing_summary;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 2: CREATE ATOMIC GRADUATE REGISTRATION FUNCTION (SECURITY INVOKER)
-- -----------------------------------------------------------------------------
-- Matches `database/schema.sql:127-252` and `database/migration_2_0.sql:251-339`
-- with explicit schema qualification on `public.users` and `public.graduate_profiles`.

CREATE FUNCTION public.register_graduate_atomic(
  p_user JSONB,
  p_profile JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_profile public.graduate_profiles%ROWTYPE;
BEGIN
  IF COALESCE(p_user->>'role', '') <> 'graduate' THEN
    RAISE EXCEPTION 'Only graduate accounts may be registered through register_graduate_atomic.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.users (
    id,
    email,
    password_hash,
    full_name,
    role,
    company_id,
    pdpa_consent,
    pdpa_consent_at,
    created_at
  )
  VALUES (
    p_user->>'id',
    LOWER(TRIM(p_user->>'email')),
    p_user->>'password_hash',
    p_user->>'full_name',
    'graduate',
    NULL,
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
    p_profile->>'id',
    v_user.id,
    p_profile->>'full_name',
    LOWER(TRIM(p_profile->>'email')),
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

-- -----------------------------------------------------------------------------
-- SECTION 3: LEAST-PRIVILEGE EXECUTE GRANTS
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) TO service_role;

-- -----------------------------------------------------------------------------
-- SECTION 4: IN-TRANSACTION VERIFICATION ASSERTIONS (Signature, Security, ACLs, DB5-009)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_fn_oid OID := 'public.register_graduate_atomic(jsonb, jsonb)'::regprocedure;
  v_secdef BOOLEAN;
  v_config TEXT[];
  v_return_type TEXT;
  v_public_fn_acl_count INTEGER;
  v_role TEXT;
BEGIN
  SELECT p.prosecdef, p.proconfig, pg_get_function_result(p.oid)
  INTO v_secdef, v_config, v_return_type
  FROM pg_proc p
  WHERE p.oid = v_fn_oid;

  IF v_secdef IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: public.register_graduate_atomic must be SECURITY INVOKER.';
  END IF;

  IF v_return_type IS DISTINCT FROM 'jsonb' THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: expected JSONB return type, got %.', COALESCE(v_return_type, 'NULL');
  END IF;

  IF v_config IS NULL OR NOT ('search_path=public' = ANY(v_config)) THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: explicit search_path=public is missing from proconfig (%).',
      COALESCE(array_to_string(v_config, ', '), 'NULL');
  END IF;

  IF NOT has_function_privilege('service_role', v_fn_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: service_role missing required EXECUTE privilege.';
  END IF;

  IF has_function_privilege('service_role', v_fn_oid, 'EXECUTE WITH GRANT OPTION') THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: service_role unexpectedly holds EXECUTE WITH GRANT OPTION.';
  END IF;

  -- Confirm PUBLIC (pseudo-grantee OID 0, DB5-009) has ZERO function ACL entries
  -- (explicitly checks COALESCE(p.proacl, acldefault('f', p.proowner)) so default
  -- PUBLIC EXECUTE when proacl IS NULL is also caught).
  SELECT COUNT(*) INTO v_public_fn_acl_count
  FROM pg_proc p
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
  WHERE p.oid = v_fn_oid
    AND acl.grantee = 0;

  IF v_public_fn_acl_count <> 0 THEN
    RAISE EXCEPTION 'RPC restoration assertion failed: PUBLIC (grantee OID 0) retains % effective function ACL entry/entries on public.register_graduate_atomic.',
      v_public_fn_acl_count;
  END IF;

  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF has_function_privilege(v_role, v_fn_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'RPC restoration assertion failed: role "%" retains effective EXECUTE privilege on public.register_graduate_atomic.',
        v_role;
    END IF;
    IF has_function_privilege(v_role, v_fn_oid, 'EXECUTE WITH GRANT OPTION') THEN
      RAISE EXCEPTION 'RPC restoration assertion failed: role "%" retains EXECUTE WITH GRANT OPTION on public.register_graduate_atomic.',
        v_role;
    END IF;
  END LOOP;
END $$;

COMMIT;
