-- SaHARA MVP 2.0 — Non-Destructive Schema Migration from MVP 1.0
-- Safely upgrades an existing MVP 1.0 Supabase PostgreSQL database without dropping
-- or overwriting existing records, including migrating legacy talent_demands -> employer_demands.
--
-- Recommended first step before running: inspect existing tables and columns with:
--   SELECT table_name, column_name, data_type
--   FROM information_schema.columns
--   WHERE table_schema = 'public'
--   ORDER BY table_name, ordinal_position;

-- 1. Ensure all 5 core tables exist (non-destructive)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('graduate', 'cedec_admin', 'employer')),
  company_id TEXT,
  pdpa_consent BOOLEAN NOT NULL DEFAULT FALSE,
  pdpa_consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  industry_sector TEXT NOT NULL,
  location TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('verified', 'pending', 'revoked')),
  loi_reference TEXT DEFAULT '',
  background_checked BOOLEAN NOT NULL DEFAULT FALSE,
  safety_scope_notes TEXT DEFAULT '',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  revocation_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS graduate_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  institution TEXT DEFAULT '',
  faculty TEXT DEFAULT '',
  qualification_level TEXT DEFAULT '',
  programme TEXT DEFAULT '',
  graduation_year INTEGER,
  transcript_status TEXT DEFAULT '',
  technical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  practical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  soft_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  fyp_title TEXT DEFAULT '',
  fyp_summary TEXT DEFAULT '',
  fyp_not_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  internship_org TEXT DEFAULT '',
  internship_role TEXT DEFAULT '',
  internship_summary TEXT DEFAULT '',
  internship_not_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  employment_status TEXT DEFAULT '',
  employment_status_updated_at TIMESTAMPTZ,
  preferred_field TEXT DEFAULT '',
  preferred_location TEXT DEFAULT '',
  availability TEXT DEFAULT '',
  experience_years TEXT DEFAULT '',
  expected_salary_rm INTEGER,
  languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  portfolio_url TEXT DEFAULT '',
  career_summary TEXT DEFAULT '',
  account_consent BOOLEAN NOT NULL DEFAULT FALSE,
  employer_preview_consent BOOLEAN NOT NULL DEFAULT FALSE,
  completion_score INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  graduate_id TEXT NOT NULL REFERENCES graduate_profiles(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  recommended_position TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Referred' CHECK (status IN ('Referred', 'Shortlisted', 'Interview Scheduled', 'Offer Extended', 'Placed', 'Declined')),
  cedec_notes TEXT DEFAULT '',
  employer_notes TEXT DEFAULT '',
  referred_by TEXT NOT NULL,
  referred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employer_demands (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  job_title TEXT NOT NULL,
  headcount INTEGER NOT NULL DEFAULT 1,
  required_qualification TEXT NOT NULL,
  technical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_intake_date TEXT NOT NULL,
  salary_range TEXT DEFAULT '',
  language_requirements TEXT DEFAULT '',
  additional_notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Under Review', 'Matching In Progress', 'Fulfilled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Add missing MVP 2.0 columns non-destructively across all 5 tables
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS company_id TEXT,
  ADD COLUMN IF NOT EXISTS pdpa_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pdpa_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS contact_phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS loi_reference TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS background_checked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS safety_scope_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revocation_reason TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE graduate_profiles
  ADD COLUMN IF NOT EXISTS practical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS soft_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS fyp_not_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS internship_not_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS transcript_status TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS employment_status_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS account_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS employer_preview_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS completion_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE referrals
  ADD COLUMN IF NOT EXISTS cedec_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS employer_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS referred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE employer_demands
  ADD COLUMN IF NOT EXISTS salary_range TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS language_requirements TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS additional_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 3. Non-destructive copy from legacy MVP 1.0 `talent_demands` table (if it exists)
-- Preserves the legacy `talent_demands` table intact; copies only rows not already in `employer_demands`.
DO $$
DECLARE
  has_legacy BOOLEAN;
  has_company_name BOOLEAN;
  has_salary_range BOOLEAN;
  has_language_requirements BOOLEAN;
  has_additional_notes BOOLEAN;
  has_technical_skills BOOLEAN;
  has_status BOOLEAN;
  has_created_at BOOLEAN;
  v_sql TEXT;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'talent_demands'
  ) INTO has_legacy;

  IF has_legacy THEN
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'company_name') INTO has_company_name;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'salary_range') INTO has_salary_range;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'language_requirements') INTO has_language_requirements;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'additional_notes') INTO has_additional_notes;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'technical_skills') INTO has_technical_skills;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'status') INTO has_status;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talent_demands' AND column_name = 'created_at') INTO has_created_at;

    v_sql := format($fmt$
      INSERT INTO employer_demands (
        id,
        company_id,
        company_name,
        job_title,
        headcount,
        required_qualification,
        technical_skills,
        expected_intake_date,
        salary_range,
        language_requirements,
        additional_notes,
        status,
        created_at
      )
      SELECT
        td.id::TEXT,
        td.company_id::TEXT,
        %s,
        COALESCE(td.job_title::TEXT, 'Untitled Role'),
        COALESCE(td.headcount::INTEGER, 1),
        COALESCE(td.required_qualification::TEXT, 'Bachelor Degree'),
        %s,
        COALESCE(td.expected_intake_date::TEXT, ''),
        %s,
        %s,
        %s,
        %s,
        %s
      FROM talent_demands td
      JOIN companies c ON c.id = td.company_id::TEXT
      ON CONFLICT (id) DO NOTHING
    $fmt$,
      CASE WHEN has_company_name THEN 'COALESCE(NULLIF(td.company_name::TEXT, ''''), c.name)' ELSE 'c.name' END,
      CASE WHEN has_technical_skills THEN 'COALESCE(to_jsonb(td.technical_skills), ''[]''::jsonb)' ELSE '''[]''::jsonb' END,
      CASE WHEN has_salary_range THEN 'COALESCE(td.salary_range::TEXT, '''')' ELSE '''''' END,
      CASE WHEN has_language_requirements THEN 'COALESCE(td.language_requirements::TEXT, '''')' ELSE '''''' END,
      CASE WHEN has_additional_notes THEN 'COALESCE(td.additional_notes::TEXT, '''')' ELSE '''''' END,
      CASE WHEN has_status THEN
        'CASE WHEN td.status::TEXT IN (''Submitted'', ''Under Review'', ''Matching In Progress'', ''Fulfilled'') THEN td.status::TEXT ELSE ''Submitted'' END'
      ELSE '''Submitted''' END,
      CASE WHEN has_created_at THEN 'COALESCE(td.created_at::TIMESTAMPTZ, NOW())' ELSE 'NOW()' END
    );

    EXECUTE v_sql;
  END IF;
END $$;

-- 4. Indexes & Row Level Security (keep RLS enabled; no permissive public policies)
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_company_id ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_companies_verification_status ON companies(verification_status);
CREATE INDEX IF NOT EXISTS idx_graduate_profiles_updated_at ON graduate_profiles(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_graduate_id ON referrals(graduate_id);
CREATE INDEX IF NOT EXISTS idx_referrals_company_id ON referrals(company_id);
CREATE INDEX IF NOT EXISTS idx_employer_demands_company_id ON employer_demands(company_id);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE employer_demands ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
REVOKE ALL ON TABLE public.users, public.companies, public.graduate_profiles, public.referrals, public.employer_demands FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.users, public.companies, public.graduate_profiles, public.referrals, public.employer_demands TO service_role;

-- 5. Install atomic graduate registration RPC (single transaction, service_role only)
CREATE OR REPLACE FUNCTION public.register_graduate_atomic(
  p_user JSONB,
  p_profile JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_profile graduate_profiles%ROWTYPE;
BEGIN
  IF COALESCE(p_user->>'role', '') <> 'graduate' THEN
    RAISE EXCEPTION 'Only graduate accounts may be registered through register_graduate_atomic.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO users (
    id, email, password_hash, full_name, role, company_id, pdpa_consent, pdpa_consent_at, created_at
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

  INSERT INTO graduate_profiles (
    id, user_id, full_name, email, phone, institution, faculty, qualification_level,
    programme, graduation_year, transcript_status, technical_skills, practical_skills,
    soft_skills, fyp_title, fyp_summary, fyp_not_applicable, internship_org,
    internship_role, internship_summary, internship_not_applicable, certifications,
    employment_status, employment_status_updated_at, preferred_field, preferred_location,
    availability, experience_years, expected_salary_rm, languages, portfolio_url,
    career_summary, account_consent, employer_preview_consent, completion_score, updated_at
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

REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM anon;
REVOKE ALL ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.register_graduate_atomic(JSONB, JSONB) TO service_role;
