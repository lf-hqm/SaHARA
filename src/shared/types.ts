export type UserRole = 'graduate' | 'cedec_admin' | 'employer';

export type EmploymentStatus =
  | ''
  | 'Looking for STEM/TVET Job'
  | 'Working in Field'
  | 'Working Outside Field'
  | 'Self-Employed / Freelance / Gig Work'
  | 'Continuing Studies';

export type QualificationLevel =
  | ''
  | 'Bachelor Degree'
  | 'TVET Diploma'
  | 'SKM Certificate'
  | 'Postgraduate (Master / PhD)';

export type TranscriptStatus =
  | ''
  | 'Official Transcript Available'
  | 'Temporary / Provisional Transcript'
  | 'Final-Year Student (In Progress)';

export type CompanyVerificationStatus = 'verified' | 'pending' | 'revoked';

export type ReferralStatus =
  | 'Referred'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Offer Extended'
  | 'Placed'
  | 'Declined';

export type DemandStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Matching In Progress'
  | 'Fulfilled';

export interface PublicUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  company_id?: string | null;
  pdpa_consent: boolean;
  pdpa_consent_at?: string | null;
  is_demo?: boolean;
}

export interface GraduateProfile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  faculty: string;
  qualification_level: QualificationLevel;
  programme: string;
  graduation_year: number | null;
  transcript_status: TranscriptStatus;
  technical_skills: string[];
  practical_skills: string[];
  soft_skills: string[];
  fyp_title: string;
  fyp_summary: string;
  fyp_not_applicable: boolean;
  internship_org: string;
  internship_role: string;
  internship_summary: string;
  internship_not_applicable: boolean;
  certifications: string[];
  employment_status: EmploymentStatus;
  employment_status_updated_at: string | null;
  preferred_field: string;
  preferred_location: string;
  availability: string;
  experience_years: string;
  expected_salary_rm: number | null;
  languages: string[];
  portfolio_url: string;
  career_summary: string;
  account_consent: boolean;
  employer_preview_consent: boolean;
  completion_score: number;
  updated_at: string;
  is_masked_preview?: boolean;
}

export interface Company {
  id: string;
  name: string;
  industry_sector: string;
  location: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string;
  verification_status: CompanyVerificationStatus;
  loi_reference: string;
  background_checked: boolean;
  safety_scope_notes: string;
  reviewed_by: string;
  reviewed_at: string | null;
  revocation_reason: string;
  created_at: string;
}

export interface Referral {
  demand_id?: string;
  id: string;
  graduate_id: string;
  company_id: string;
  recommended_position: string;
  status: ReferralStatus;
  cedec_notes: string;
  employer_notes: string;
  referred_by: string;
  referred_at: string;
  updated_at: string;
  // Enriched view fields
  graduate_name?: string;
  graduate_programme?: string;
  graduate_qualification?: string;
  graduate_graduation_year?: number | null;
  graduate_skills?: string[];
  graduate_email?: string;
  graduate_phone?: string;
  graduate_fyp_title?: string;
  graduate_internship_org?: string;
  company_name?: string;
  company_sector?: string;
  company_location?: string;
  company_verification_status?: CompanyVerificationStatus;
  company_loi_reference?: string;
}

export interface EmployerDemand {
  opportunity_type?: string;
  workplace_location?: string;
  id: string;
  company_id: string;
  company_name: string;
  job_title: string;
  headcount: number;
  required_qualification: string;
  technical_skills: string[];
  expected_intake_date: string;
  salary_range: string;
  language_requirements: string;
  additional_notes: string;
  status: DemandStatus;
  created_at: string;
}

export interface AnalyticsSummary {
  total_graduates: number;
  seeking_employment: number;
  employed_in_field: number;
  employed_outside_field: number;
  self_employed_gig: number;
  continuing_studies: number;
  status_unconfirmed: number;
  profiles_requiring_updates: number;
  active_referrals: number;
  placed_referrals: number;
  verified_companies: number;
  pending_companies: number;
  revoked_companies: number;
  open_employer_requests: number;
  cohort_breakdown: Array<{ year: string; total: number; employed_or_gig: number; seeking: number }>;
  qualification_breakdown: Array<{ level: string; count: number }>;
  status_breakdown: Array<{ status: string; count: number }>;
}

export type DatabaseHealthStatus =
  | 'demo_memory'
  | 'supabase_connected'
  | 'invalid_credentials'
  | 'insufficient_permissions'
  | 'missing_schema'
  | 'supabase_unavailable';

export interface HealthResponse {
  ok: boolean;
  storage_mode: 'supabase' | 'demo_memory' | 'configuration_error';
  storage_label: string;
  is_demo_mode: boolean;
  database_status?: DatabaseHealthStatus;
  schema_ready?: boolean;
  checks?: {
    url_valid: boolean;
    key_configured: boolean;
    key_source?: 'SUPABASE_SECRET_KEY' | 'SUPABASE_SERVICE_ROLE_KEY' | 'none';
    key_type?: 'secret' | 'legacy_jwt' | 'none';
    reachable: boolean;
    authenticated?: boolean;
    permissions_ok?: boolean;
    required_tables_ready: boolean;
    missing_tables?: string[];
    denied_tables?: string[];
  };
  error?: string;
  version: string;
}
