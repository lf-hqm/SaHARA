import type { GraduateProfile } from './types.ts';

/**
 * SaHARA — Step 5B.2 Isolated Profile & Resume Data Contracts
 *
 * Intentionally isolated from active production registration and profile update
 * routes until the Step 5B.2 database migration is reviewed, approved, executed,
 * and verified in Step 5B.3.
 */

// ---------------------------------------------------------------------------
// 1. Academic Stage & Opportunity Preference (Separate Dimensions)
// ---------------------------------------------------------------------------

export const ACADEMIC_STAGE_VALUES = [
  'active_student',
  'final_year_student',
  'fresh_graduate',
  'experienced_alumni',
  'continuing_studies',
] as const;

export type AcademicStage = (typeof ACADEMIC_STAGE_VALUES)[number];

export const OPPORTUNITY_PREFERENCE_VALUES = [
  'internship',
  'full_time',
  'part_time',
  'open_to_multiple',
  'not_currently_seeking',
] as const;

export type OpportunityPreference = (typeof OPPORTUNITY_PREFERENCE_VALUES)[number];

export interface BilingualLabel {
  en: string;
  bm: string;
}

export const ACADEMIC_STAGE_LABELS: Readonly<Record<AcademicStage, BilingualLabel>> = {
  active_student: {
    en: 'Active Student',
    bm: 'Pelajar Aktif',
  },
  final_year_student: {
    en: 'Final-Year Student',
    bm: 'Pelajar Tahun Akhir',
  },
  fresh_graduate: {
    en: 'Fresh Graduate',
    bm: 'Graduan Baharu',
  },
  experienced_alumni: {
    en: 'Experienced Alumni',
    bm: 'Alumni Berpengalaman',
  },
  continuing_studies: {
    en: 'Continuing Studies (Postgraduate / Further Qualification)',
    bm: 'Menyambung Pengajian (Pascasiswazah / Kelayakan Lanjutan)',
  },
};

export const OPPORTUNITY_PREFERENCE_LABELS: Readonly<Record<OpportunityPreference, BilingualLabel>> = {
  internship: {
    en: 'Internship / Industrial Training',
    bm: 'Latihan Industri / Praktikal',
  },
  full_time: {
    en: 'Full-Time Employment',
    bm: 'Pekerjaan Sepenuh Masa',
  },
  part_time: {
    en: 'Part-Time / Flexible Work',
    bm: 'Pekerjaan Separuh Masa / Fleksibel',
  },
  open_to_multiple: {
    en: 'Open to Multiple Opportunities',
    bm: 'Terbuka kepada Pelbagai Peluang',
  },
  not_currently_seeking: {
    en: 'Not Currently Seeking Opportunities',
    bm: 'Tidak Sedang Mencari Peluang Buat Masa Ini',
  },
};

// ---------------------------------------------------------------------------
// 2. Structured Profile Sub-Record Contracts
// ---------------------------------------------------------------------------

export const WORK_EXPERIENCE_TYPES = [
  'full_time',
  'part_time',
  'internship',
  'freelance',
  'apprenticeship',
  'contract',
  'volunteer',
] as const;

export type WorkExperienceType = (typeof WORK_EXPERIENCE_TYPES)[number];

export const WORK_EXPERIENCE_TYPE_LABELS: Readonly<Record<WorkExperienceType, BilingualLabel>> = {
  full_time: { en: 'Full-Time', bm: 'Sepenuh Masa' },
  part_time: { en: 'Part-Time', bm: 'Separuh Masa' },
  internship: { en: 'Internship / Industrial Training', bm: 'Latihan Industri / Praktikal' },
  freelance: { en: 'Freelance', bm: 'Pekerja Bebas' },
  apprenticeship: { en: 'Apprenticeship', bm: 'Perantisan' },
  contract: { en: 'Contract', bm: 'Kontrak' },
  volunteer: { en: 'Volunteer', bm: 'Sukarelawan' },
};

export const PROJECT_CATEGORIES = [
  'fyp',
  'academic',
  'personal',
  'industry',
  'hackathon',
  'research',
  'open_source',
  'other',
] as const;

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const PROJECT_CATEGORY_LABELS: Readonly<Record<ProjectCategory, BilingualLabel>> = {
  fyp: { en: 'Final-Year Project (FYP)', bm: 'Projek Tahun Akhir (PTA)' },
  academic: { en: 'Academic Project', bm: 'Projek Akademik' },
  personal: { en: 'Personal Project', bm: 'Projek Peribadi' },
  industry: { en: 'Industry Collaboration', bm: 'Kolaborasi Industri' },
  hackathon: { en: 'Hackathon / Competition', bm: 'Hackathon / Pertandingan' },
  research: { en: 'Research Project', bm: 'Projek Penyelidikan' },
  open_source: { en: 'Open Source', bm: 'Sumber Terbuka' },
  other: { en: 'Other Project', bm: 'Projek Lain' },
};

export const ACTIVITY_AWARD_CATEGORIES = [
  'leadership',
  'volunteering',
  'extracurricular',
  'award',
  'scholarship',
  'competition',
  'community',
] as const;

export type ActivityAwardCategory = (typeof ACTIVITY_AWARD_CATEGORIES)[number];

export const ACTIVITY_AWARD_CATEGORY_LABELS: Readonly<
  Record<ActivityAwardCategory, BilingualLabel>
> = {
  leadership: { en: 'Leadership', bm: 'Kepimpinan' },
  volunteering: { en: 'Volunteering', bm: 'Kesukarelawanan' },
  extracurricular: { en: 'Extracurricular Activity', bm: 'Aktiviti Kokurikulum' },
  award: { en: 'Award / Recognition', bm: 'Anugerah / Pengiktirafan' },
  scholarship: { en: 'Scholarship', bm: 'Biasiswa' },
  competition: { en: 'Competition', bm: 'Pertandingan' },
  community: { en: 'Community Involvement', bm: 'Penglibatan Komuniti' },
};

export interface OtherProfessionalLink {
  id: string;
  label: string;
  url: string;
}

export interface AdditionalEducationEntry {
  id: string;
  institution: string;
  qualification: string;
  programme: string;
  start_month: string; // YYYY-MM
  end_month: string | null; // YYYY-MM or null when currently studying
  is_current: boolean;
  cgpa: number | null;
  cgpa_scale: number | null;
  relevant_coursework: string[];
  academic_honours: string;
}

export interface WorkExperienceEntry {
  id: string;
  organisation: string;
  position: string;
  experience_type: WorkExperienceType;
  location: string;
  start_month: string; // YYYY-MM
  end_month: string | null; // YYYY-MM or null when is_current is true
  is_current: boolean;
  description: string;
  highlights: string[];
}

export interface ProjectEntry {
  id: string;
  title: string;
  role: string;
  category: ProjectCategory;
  start_month: string | null; // Optional YYYY-MM
  end_month: string | null; // Optional YYYY-MM
  is_ongoing: boolean;
  description: string;
  technologies: string[];
  url: string;
  highlights: string[];
}

export interface ActivityAwardEntry {
  id: string;
  title: string;
  category: ActivityAwardCategory;
  organisation: string;
  role: string;
  start_month: string | null; // Optional YYYY-MM
  end_month: string | null; // Optional YYYY-MM
  is_ongoing: boolean;
  description: string;
  achievement: string;
}

export interface DetailedCertificationEntry {
  id: string;
  name: string;
  issuer: string;
  issue_month: string; // YYYY-MM
  expiry_month: string | null; // Optional YYYY-MM
  credential_id: string;
  credential_url: string;
}

/**
 * Private third-party referee record stored strictly in `graduate_private_profiles`.
 * Never included in masked employer previews, CEDeC CSV exports, or referral responses.
 */
export interface ProfessionalReferenceEntry {
  id: string;
  name: string;
  position: string;
  organisation: string;
  relationship: string;
  email: string; // Optional; empty string when omitted
  phone: string; // Optional; empty string when omitted
  consent_attested: boolean;
  consent_attested_at: string | null; // Server-generated ISO-8601 timestamp when persisted
}

// ---------------------------------------------------------------------------
// 3. Versioned Resume Preferences Contract
// ---------------------------------------------------------------------------

export const CURRENT_RESUME_PREFERENCES_VERSION = 1;

export const RESUME_TEMPLATE_IDS = [
  'ats_friendly',
  'classic',
  'modern',
  'professional',
  'executive',
  'creative',
  'fresh_graduate',
  'stem_technical',
] as const;

export type ResumeTemplateId = (typeof RESUME_TEMPLATE_IDS)[number];

export const RESUME_COLOR_THEMES = [
  'navy_teal',
  'classic_slate',
  'forest_emerald',
  'burgundy_ink',
  'charcoal_mono',
  'royal_blue',
] as const;

export type ResumeColorTheme = (typeof RESUME_COLOR_THEMES)[number];

export const RESUME_FONT_PRESETS = [
  'inter_clean',
  'source_serif',
  'ibm_plex',
  'georgia_classic',
  'system_sans',
] as const;

export type ResumeFontPreset = (typeof RESUME_FONT_PRESETS)[number];

export const RESUME_PAGE_SIZES = ['A4', 'Letter'] as const;
export type ResumePageSize = (typeof RESUME_PAGE_SIZES)[number];

export const RESUME_LAYOUTS = ['single_column', 'two_column'] as const;
export type ResumeLayout = (typeof RESUME_LAYOUTS)[number];

export const RESUME_LANGUAGES = ['en', 'bm'] as const;
export type ResumeLanguage = (typeof RESUME_LANGUAGES)[number];

export const RESUME_REFERENCE_DISPLAY_MODES = [
  'upon_request',
  'hidden',
  'show_details',
] as const;

export type ResumeReferenceDisplayMode = (typeof RESUME_REFERENCE_DISPLAY_MODES)[number];

export const RESUME_SPACING_PRESETS = ['compact', 'standard', 'relaxed'] as const;
export type ResumeSpacingPreset = (typeof RESUME_SPACING_PRESETS)[number];

export const RESUME_SECTION_IDS = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'activities_awards',
  'languages',
  'references',
] as const;

export type ResumeSectionId = (typeof RESUME_SECTION_IDS)[number];

export interface ResumePreferences {
  schema_version: number;
  template_id: ResumeTemplateId;
  color_theme: ResumeColorTheme;
  font_preset: ResumeFontPreset;
  page_size: ResumePageSize;
  layout: ResumeLayout;
  section_order: ResumeSectionId[];
  section_visibility: Record<ResumeSectionId, boolean>;
  language: ResumeLanguage;
  show_photo: boolean;
  show_sahara_branding: boolean;
  reference_display_mode: ResumeReferenceDisplayMode;
  spacing: ResumeSpacingPreset;
}

// ---------------------------------------------------------------------------
// 4. Composite Profile & Isolated Private Profile Contracts
// ---------------------------------------------------------------------------

/**
 * Extended Graduate/Student profile fields prepared for Step 5B.2+.
 * All new fields are optional so existing `GraduateProfile` objects remain 100% valid.
 */
export interface ExtendedGraduateProfileFields {
  academic_stage?: AcademicStage | null;
  opportunity_preference?: OpportunityPreference | null;
  expected_graduation_month?: string | null; // Validated YYYY-MM
  cgpa?: number | null;
  cgpa_scale?: number | null;
  headline?: string;
  current_location?: string;
  linkedin_url?: string;
  github_url?: string;
  other_links?: OtherProfessionalLink[];
  additional_education?: AdditionalEducationEntry[];
  work_experiences?: WorkExperienceEntry[];
  projects?: ProjectEntry[];
  activities_awards?: ActivityAwardEntry[];
  detailed_certifications?: DetailedCertificationEntry[];
}

export interface ExtendedGraduateProfile extends GraduateProfile, ExtendedGraduateProfileFields {}

/**
 * Dedicated owner-scoped private profile record (`public.graduate_private_profiles`).
 * Kept completely outside `graduate_profiles` so broad reads, employer previews,
 * referral enrichment, and CSV exports can never accidentally expose private data.
 */
export interface GraduatePrivateProfile {
  graduate_id: string;
  user_id: string;
  professional_references: ProfessionalReferenceEntry[];
  profile_photo_path: string | null;
  resume_preferences: ResumePreferences;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// 5. Validation & Payload Limits (Respects Existing 512 KB Global JSON Limit)
// ---------------------------------------------------------------------------

/**
 * Aggregate UTF-8 byte budget for extended profile + private profile JSON payloads.
 * Sized well below the existing Express `express.json({ limit: '512kb' })` cap
 * (`src/server/apiRouter.ts:226`) so the global limit never needs to be increased.
 */
export const MAX_EXTENDED_PROFILE_PAYLOAD_BYTES = 160 * 1024; // 160 KB
export const MAX_PRIVATE_PROFILE_PAYLOAD_BYTES = 32 * 1024; // 32 KB

export const STRUCTURED_ARRAY_LIMITS = {
  other_links: 3,
  additional_education: 5,
  work_experiences: 15,
  projects: 15,
  activities_awards: 15,
  detailed_certifications: 15,
  professional_references: 3,
} as const;

export const EXTENDED_FIELD_MAX_LENGTHS = {
  headline: 120,
  current_location: 120,
  linkedin_url: 300,
  github_url: 300,
  entry_id: 64,
  link_label: 60,
  link_url: 300,
  institution: 200,
  qualification: 120,
  programme: 200,
  academic_honours: 160,
  coursework_item: 80,
  organisation: 160,
  position: 120,
  location: 120,
  description: 1000,
  highlight_item: 220,
  project_title: 180,
  project_role: 100,
  technology_item: 60,
  activity_title: 160,
  activity_role: 100,
  activity_achievement: 240,
  cert_name: 180,
  cert_issuer: 160,
  cert_credential_id: 100,
  ref_name: 120,
  ref_position: 120,
  ref_organisation: 160,
  ref_relationship: 100,
  ref_email: 160,
  ref_phone: 40,
  photo_path: 255,
} as const;

export const NESTED_LIST_LIMITS = {
  relevant_coursework: 12,
  highlights: 8,
  technologies: 15,
} as const;

// ---------------------------------------------------------------------------
// 6. Private Photograph Storage Preparation Contract (Step 5F Blueprint)
// ---------------------------------------------------------------------------

export const PRIVATE_PHOTO_STORAGE_CONTRACT = {
  bucketName: 'sahara-profile-photos',
  isPublicBucket: false,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  allowedExtensions: ['jpg', 'jpeg', 'png', 'webp'] as const,
  rejectedMimeTypes: ['image/svg+xml', 'image/gif', 'application/octet-stream'] as const,
  maxUploadBytes: 2 * 1024 * 1024, // 2 MB raw upload ceiling
  targetCompressedBytes: 200 * 1024, // ~200 KB after client-side resize/WebP/JPEG compression
  maxPixelDimension: 1024, // Max width or height (px)
  recommendedSquareDimension: 512, // 512x512 px portrait crop
  signedUrlTtlSeconds: 300, // 5-minute short-lived signed URL
  expectedSegmentCount: 3,
  rootPrefix: 'graduates',
  // Server-controlled filename segment pattern: <server_generated_filename>.<ext>
  filenamePattern: /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(jpg|jpeg|png|webp)$/,
  // General structural object key pattern: graduates/<graduate_id>/<filename>.<ext>
  // Note: Owner binding MUST compare segment[1] === graduate_id via direct equality (never regex interpolation).
  pathPattern: /^graduates\/[^/\\]+\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(jpg|jpeg|png|webp)$/,
} as const;

// ---------------------------------------------------------------------------
// 7. Role-Based Data Visibility Allowlists (Section 14)
// ---------------------------------------------------------------------------

export type ProfileViewerRole =
  | 'owner'
  | 'cedec_admin'
  | 'employer_masked'
  | 'employer_referral'
  | 'public';

/**
 * Explicit allowlist of `graduate_profiles` columns safe for each role.
 * Prefer explicit field projection over broad object spread + deletion so future
 * columns are never accidentally leaked.
 */
export const OWNER_PROFILE_ALLOWLIST = [
  'id',
  'user_id',
  'full_name',
  'email',
  'phone',
  'institution',
  'faculty',
  'qualification_level',
  'programme',
  'graduation_year',
  'transcript_status',
  'technical_skills',
  'practical_skills',
  'soft_skills',
  'fyp_title',
  'fyp_summary',
  'fyp_not_applicable',
  'internship_org',
  'internship_role',
  'internship_summary',
  'internship_not_applicable',
  'certifications',
  'employment_status',
  'employment_status_updated_at',
  'preferred_field',
  'preferred_location',
  'availability',
  'experience_years',
  'expected_salary_rm',
  'languages',
  'portfolio_url',
  'career_summary',
  'account_consent',
  'employer_preview_consent',
  'completion_score',
  'updated_at',
  // Extended Step 5B.2 fields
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
  'detailed_certifications',
] as const;

export const CEDEC_PROFILE_ALLOWLIST = [
  ...OWNER_PROFILE_ALLOWLIST,
] as const;

/**
 * Employer browsing opted-in masked previews (`employer_preview_consent = true`)
 * receives ONLY non-identifying summary fields.
 *
 * Strictly EXCLUDED from automatic masked employer previews:
 * - Direct contact details (`email`, `phone` are masked; `portfolio_url` blanked)
 * - Personal links & current location (`linkedin_url`, `github_url`, `other_links`, `current_location`)
 * - Sensitive academic/employment records requiring additional consent or an
 *   authorised CEDeC referral (`cgpa`, `cgpa_scale`, `additional_education`, `work_experiences`)
 * - ALL private resume fields (`professional_references`, `profile_photo_path`, `resume_preferences`)
 *
 * In addition, nested structured JSONB arrays permitted in masked preview
 * (`projects`, `activities_awards`, `detailed_certifications`) MUST pass through
 * explicit nested redaction (`redactStructuredFieldsForEmployerMasked`) to strip
 * project URLs, certification credential IDs/URLs, and accidental contact details.
 */
export const EMPLOYER_MASKED_PROFILE_ALLOWLIST = [
  'id',
  'full_name',
  'institution',
  'faculty',
  'qualification_level',
  'programme',
  'graduation_year',
  'transcript_status',
  'technical_skills',
  'practical_skills',
  'soft_skills',
  'fyp_title',
  'fyp_summary',
  'fyp_not_applicable',
  'internship_org',
  'internship_role',
  'internship_summary',
  'internship_not_applicable',
  'certifications',
  'employment_status',
  'preferred_field',
  'preferred_location',
  'availability',
  'experience_years',
  'expected_salary_rm',
  'languages',
  'career_summary',
  'employer_preview_consent',
  'completion_score',
  'updated_at',
  // Safe extended professional/academic summary fields (nested arrays redacted separately)
  'academic_stage',
  'opportunity_preference',
  'expected_graduation_month',
  'headline',
  'projects',
  'activities_awards',
  'detailed_certifications',
] as const;

/**
 * Extended profile fields that MUST NOT be disclosed to employers merely because
 * general `employer_preview_consent` is enabled; require either an authorised
 * CEDeC referral or a future explicit per-category consent toggle.
 */
export const ADDITIONAL_CONSENT_OR_REFERRAL_FIELDS = [
  'cgpa',
  'cgpa_scale',
  'additional_education',
  'work_experiences',
] as const;

/**
 * Verified employer receiving an authorised CEDeC referral receives candidate
 * contact details, professional links, CGPA, and full structured academic/work
 * history, but NEVER `graduate_private_profiles` fields
 * (`professional_references`, `profile_photo_path`, `resume_preferences`).
 */
export const EMPLOYER_REFERRAL_PROFILE_ALLOWLIST = [
  ...EMPLOYER_MASKED_PROFILE_ALLOWLIST,
  ...ADDITIONAL_CONSENT_OR_REFERRAL_FIELDS,
  'email',
  'phone',
  'portfolio_url',
  'linkedin_url',
  'github_url',
  'other_links',
  'current_location',
] as const;

export const PRIVATE_ONLY_FIELD_NAMES = [
  'professional_references',
  'profile_photo_path',
  'resume_preferences',
] as const;
