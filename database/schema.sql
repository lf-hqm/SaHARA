-- SaHARA MVP 2.0 — Core PostgreSQL Schema (Supabase-compatible)
-- Non-destructive CREATE IF NOT EXISTS definitions.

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

-- Enable Row Level Security (server accesses via service_role key)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE graduate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE employer_demands ENABLE ROW LEVEL SECURITY;
