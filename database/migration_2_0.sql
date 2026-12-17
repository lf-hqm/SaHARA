-- SaHARA MVP 2.0 — Non-Destructive Schema Migration from MVP 1.0
-- Safely adds new columns introduced in MVP 2.0 without dropping or overwriting existing records.

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS background_checked BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS safety_scope_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revocation_reason TEXT DEFAULT '';

ALTER TABLE graduate_profiles
  ADD COLUMN IF NOT EXISTS practical_skills JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS soft_skills JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS fyp_not_applicable BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS internship_not_applicable BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS certifications JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS transcript_status TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS employment_status_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS account_consent BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS employer_preview_consent BOOLEAN DEFAULT FALSE;

ALTER TABLE employer_demands
  ADD COLUMN IF NOT EXISTS salary_range TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS language_requirements TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS additional_notes TEXT DEFAULT '';
