/**
 * SaHARA — Step 5C.1 Explicit Role-Specific Response Contracts, Payload Guards,
 * and Server-Side Private Profile Safeguards.
 *
 * Security design principles:
 * - Every externally returned object is constructed field-by-field from an explicit
 *   allowlist. Zero `{ ...databaseRow }` spreading is permitted in API responses.
 * - Unknown top-level or nested database columns are automatically omitted.
 * - Inactive Step 5B.2 extended profile columns and `graduate_private_profiles`
 *   fields cannot be written through existing endpoints until Step 5C.2+ is approved.
 * - Raw `profile_photo_path` storage paths are NEVER returned to browser clients,
 *   including the authenticated graduate owner.
 */

import { createHmac, randomBytes } from 'node:crypto';
import {
  maskGraduateForEmployerPreview,
  normalizeDisplayStringList,
  sanitizeQualificationLevelEnum,
  scrubContactInfoFromText,
  type EmployerMaskedGraduatePreview,
} from '../shared/logic.ts';
import {
  RESUME_SECTION_IDS,
  type AcademicStage,
  type ActivityAwardEntry,
  type AdditionalEducationEntry,
  type DetailedCertificationEntry,
  type ExtendedGraduateProfileFields,
  type GraduatePrivateProfile,
  type OpportunityPreference,
  type OtherProfessionalLink,
  type ProfessionalReferenceEntry,
  type ProjectEntry,
  type ResumeLanguage,
  type ResumePreferences,
  type WorkExperienceEntry,
} from '../shared/profileContracts.ts';
import {
  inspectStoredResumePreferences,
  normalizeResumePreferences,
  serializeActivityAwardItem,
  serializeAdditionalEducationItem,
  serializeDetailedCertificationItem,
  serializeOtherLinkItem,
  serializeProfessionalReferenceItem,
  serializeProjectItem,
  serializeWorkExperienceItem,
  type StoredResumePreferencesStatus,
} from '../shared/profileFoundation.ts';
import type {
  AnalyticsSummary,
  Company,
  CompanyVerificationStatus,
  DemandStatus,
  EmployerDemand,
  EmploymentStatus,
  GraduateProfile,
  PublicUser,
  QualificationLevel,
  Referral,
  ReferralStatus,
  TranscriptStatus,
  UserRole,
} from '../shared/types.ts';

// ---------------------------------------------------------------------------
// 1. Strict Request-Body Key Allowlists (Mass-Assignment & Inactive-Field Guards)
// ---------------------------------------------------------------------------

/**
 * Legacy graduate profile fields editable by the authenticated graduate owner
 * in Step 5C.1. Extended Step 5B.2 fields remain intentionally disabled until Step 5C.2.
 */
export const GRADUATE_EDITABLE_LEGACY_FIELDS = [
  'full_name',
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
] as const;

const GRADUATE_EDITABLE_LEGACY_SET = new Set<string>(GRADUATE_EDITABLE_LEGACY_FIELDS);

/**
 * Registration accepts the editable legacy profile fields plus account credentials
 * and legacy `pdpa_consent` alias (`role: 'graduate'` is checked separately so non-graduate
 * role escalation returns 403).
 */
const REGISTRATION_ALLOWED_KEY_SET = new Set<string>([
  ...GRADUATE_EDITABLE_LEGACY_FIELDS,
  'email',
  'password',
  'pdpa_consent',
  'role',
]);

/**
 * Protected read-only metadata echoed on full-object PUT requests by legacy clients.
 * On PUT, exact unchanged echoes matching the authoritative record are permitted;
 * any attempted modification is strictly rejected. On PATCH, any presence is rejected.
 */
const PROTECTED_READONLY_PROFILE_ECHO_KEYS = new Set<string>([
  'id',
  'user_id',
  'email',
  'completion_score',
  'updated_at',
  'employment_status_updated_at',
]);

/**
 * Fields that are ALWAYS forbidden in graduate registration or self-service profile updates.
 */
export const PROTECTED_FORBIDDEN_MUTATION_KEYS = new Set<string>([
  'id',
  'user_id',
  'role',
  'company_id',
  'password_hash',
  'completion_score',
  'updated_at',
  'created_at',
  'employment_status_updated_at',
  'pdpa_consent_at',
  'is_demo',
  'is_masked_preview',
  'profile_photo_path',
  'professional_references',
  'resume_preferences',
]);

/**
 * The 15 Step 5B.2 extended graduate_profiles columns installed in PostgreSQL but
 * strictly disabled for writes until Step 5C.2 is approved and activated.
 */
export const INACTIVE_EXTENDED_PROFILE_FIELDS = new Set<string>([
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
]);

export interface PayloadKeyValidationResult {
  valid: boolean;
  error?: string;
  field?: string;
}

export function validateRegistrationBodyKeys(
  body: Record<string, unknown>
): PayloadKeyValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Registration payload must be a valid JSON object.' };
  }

  for (const key of Object.keys(body)) {
    if (body[key] === undefined) continue;
    if (key === 'role') continue; // Checked explicitly by the route (non-graduate -> 403)
    if (REGISTRATION_ALLOWED_KEY_SET.has(key)) continue;

    if (INACTIVE_EXTENDED_PROFILE_FIELDS.has(key)) {
      return {
        valid: false,
        field: key,
        error: 'One or more extended profile fields are not enabled for editing yet.',
      };
    }

    if (PROTECTED_FORBIDDEN_MUTATION_KEYS.has(key)) {
      return {
        valid: false,
        field: key,
        error: 'One or more protected fields cannot be supplied during registration.',
      };
    }

    return {
      valid: false,
      error: 'One or more unsupported registration fields are not permitted.',
    };
  }

  return { valid: true };
}

export function validateGraduateUpdateBodyKeys(
  body: Record<string, unknown>,
  existing: GraduateProfile,
  method: 'PUT' | 'PATCH'
): PayloadKeyValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Profile update payload must be a valid JSON object.' };
  }

  for (const key of Object.keys(body)) {
    const incomingVal = body[key];
    if (incomingVal === undefined) continue;

    if (GRADUATE_EDITABLE_LEGACY_SET.has(key)) {
      continue;
    }

    if (INACTIVE_EXTENDED_PROFILE_FIELDS.has(key)) {
      return {
        valid: false,
        field: key,
        error: 'One or more extended profile fields are not enabled for editing yet.',
      };
    }

    if (PROTECTED_READONLY_PROFILE_ECHO_KEYS.has(key)) {
      const existingVal = existing[key as keyof GraduateProfile];
      // On PUT, permit exact unchanged echoes for backward compatibility with full-object PUT payloads,
      // while rejecting any attempted change to protected identity, score, or server-managed timestamps.
      if (method === 'PUT' && incomingVal === existingVal) {
        continue;
      }
      return {
        valid: false,
        field: key,
        error: 'One or more protected profile fields cannot be modified.',
      };
    }

    if (PROTECTED_FORBIDDEN_MUTATION_KEYS.has(key)) {
      return {
        valid: false,
        field: key,
        error: 'One or more protected profile fields cannot be modified.',
      };
    }

    return {
      valid: false,
      error: 'One or more unsupported profile fields are not permitted.',
    };
  }

  return { valid: true };
}

// ---------------------------------------------------------------------------
// 1b. Strict Explicit Boolean Consent Validation (SEC-5C-003) & Log Redaction
// ---------------------------------------------------------------------------

export interface RegistrationConsentValidationResult {
  valid: boolean;
  accountConsent: boolean;
  employerPreviewConsent: boolean;
  error?: string;
  field?: 'account_consent' | 'employer_preview_consent';
}

/**
 * Validates registration consent fields strictly using explicit Boolean checks.
 * - Supports `account_consent` and legacy alias `pdpa_consent`.
 * - Rejects missing, `false`, non-Boolean (`"true"`, `"false"`, `"0"`, `1`, `0`, `null`, `{}`, `[]`),
 *   and conflicting `account_consent` vs `pdpa_consent` values.
 * - `employer_preview_consent` defaults to `false` when omitted and MUST be an explicit Boolean
 *   when supplied.
 */
export function parseRegistrationConsents(
  body: Record<string, unknown>
): RegistrationConsentValidationResult {
  const hasAccountConsent = Object.prototype.hasOwnProperty.call(body, 'account_consent') && body.account_consent !== undefined;
  const hasPdpaConsent = Object.prototype.hasOwnProperty.call(body, 'pdpa_consent') && body.pdpa_consent !== undefined;

  if (!hasAccountConsent && !hasPdpaConsent) {
    return {
      valid: false,
      accountConsent: false,
      employerPreviewConsent: false,
      field: 'account_consent',
      error: 'Please review and agree to how your information will be used before creating an account.',
    };
  }

  if (hasAccountConsent && typeof body.account_consent !== 'boolean') {
    return {
      valid: false,
      accountConsent: false,
      employerPreviewConsent: false,
      field: 'account_consent',
      error: 'Account consent must be explicitly confirmed as true.',
    };
  }

  if (hasPdpaConsent && typeof body.pdpa_consent !== 'boolean') {
    return {
      valid: false,
      accountConsent: false,
      employerPreviewConsent: false,
      field: 'account_consent',
      error: 'Account consent must be explicitly confirmed as true.',
    };
  }

  if (hasAccountConsent && hasPdpaConsent && body.account_consent !== body.pdpa_consent) {
    return {
      valid: false,
      accountConsent: false,
      employerPreviewConsent: false,
      field: 'account_consent',
      error: 'Conflicting consent values were submitted. Please review your consent selection and try again.',
    };
  }

  const resolvedAccountConsent = hasAccountConsent
    ? (body.account_consent as boolean)
    : (body.pdpa_consent as boolean);

  if (resolvedAccountConsent !== true) {
    return {
      valid: false,
      accountConsent: false,
      employerPreviewConsent: false,
      field: 'account_consent',
      error: 'Please review and agree to how your information will be used before creating an account.',
    };
  }

  const hasPreviewConsent =
    Object.prototype.hasOwnProperty.call(body, 'employer_preview_consent') &&
    body.employer_preview_consent !== undefined;

  if (hasPreviewConsent && typeof body.employer_preview_consent !== 'boolean') {
    return {
      valid: false,
      accountConsent: true,
      employerPreviewConsent: false,
      field: 'employer_preview_consent',
      error: 'Employer preview consent must be a boolean value.',
    };
  }

  return {
    valid: true,
    accountConsent: true,
    employerPreviewConsent: hasPreviewConsent ? (body.employer_preview_consent as boolean) : false,
  };
}

export interface ProfileUpdateConsentValidationResult {
  valid: boolean;
  accountConsent: boolean;
  employerPreviewConsent: boolean;
  error?: string;
  field?: 'account_consent' | 'employer_preview_consent';
}

/**
 * Validates optional consent updates on PUT/PATCH /api/graduates/:id.
 * - Preserves existing consent booleans when omitted.
 * - Rejects any non-Boolean value supplied for `account_consent` or `employer_preview_consent`.
 */
export function parseProfileUpdateConsents(
  body: Record<string, unknown>,
  existing: Pick<GraduateProfile, 'account_consent' | 'employer_preview_consent'>
): ProfileUpdateConsentValidationResult {
  const hasAccountConsent =
    Object.prototype.hasOwnProperty.call(body, 'account_consent') &&
    body.account_consent !== undefined;
  if (hasAccountConsent && typeof body.account_consent !== 'boolean') {
    return {
      valid: false,
      accountConsent: existing.account_consent,
      employerPreviewConsent: existing.employer_preview_consent,
      field: 'account_consent',
      error: 'Account consent must be a boolean value.',
    };
  }

  const hasPreviewConsent =
    Object.prototype.hasOwnProperty.call(body, 'employer_preview_consent') &&
    body.employer_preview_consent !== undefined;
  if (hasPreviewConsent && typeof body.employer_preview_consent !== 'boolean') {
    return {
      valid: false,
      accountConsent: existing.account_consent,
      employerPreviewConsent: existing.employer_preview_consent,
      field: 'employer_preview_consent',
      error: 'Employer preview consent must be a boolean value.',
    };
  }

  return {
    valid: true,
    accountConsent: hasAccountConsent ? (body.account_consent as boolean) : existing.account_consent,
    employerPreviewConsent: hasPreviewConsent
      ? (body.employer_preview_consent as boolean)
      : existing.employer_preview_consent,
  };
}

const LOG_JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const LOG_SUPABASE_KEY_RE = /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}\b/g;
const LOG_BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;

/**
 * Sanitises error messages before writing to server logs so emails, JWT tokens,
 * Bearer headers, and Supabase secret keys are never leaked into stdout/stderr.
 */
export function sanitizeServerLogMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unexpected server error';
  return scrubContactInfoFromText(raw)
    .replace(LOG_JWT_RE, '[redacted-jwt]')
    .replace(LOG_SUPABASE_KEY_RE, '[redacted-key]')
    .replace(LOG_BEARER_RE, 'Bearer [redacted-token]')
    .slice(0, 300);
}

// ---------------------------------------------------------------------------
// 2. Contract #1 & #2: Graduate Own Profile & CEDeC Authorised Profile DTOs
// ---------------------------------------------------------------------------

function buildExplicitLegacyGraduateProfileDto(row: GraduateProfile): GraduateProfile {
  return {
    id: String(row.id || ''),
    user_id: String(row.user_id || ''),
    full_name: String(row.full_name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    institution: String(row.institution || ''),
    faculty: String(row.faculty || ''),
    qualification_level: (row.qualification_level || '') as QualificationLevel,
    programme: String(row.programme || ''),
    graduation_year: typeof row.graduation_year === 'number' ? row.graduation_year : null,
    transcript_status: (row.transcript_status || '') as TranscriptStatus,
    technical_skills: normalizeDisplayStringList(row.technical_skills),
    practical_skills: normalizeDisplayStringList(row.practical_skills),
    soft_skills: normalizeDisplayStringList(row.soft_skills),
    fyp_title: String(row.fyp_title || ''),
    fyp_summary: String(row.fyp_summary || ''),
    fyp_not_applicable: Boolean(row.fyp_not_applicable),
    internship_org: String(row.internship_org || ''),
    internship_role: String(row.internship_role || ''),
    internship_summary: String(row.internship_summary || ''),
    internship_not_applicable: Boolean(row.internship_not_applicable),
    certifications: normalizeDisplayStringList(row.certifications),
    employment_status: (row.employment_status || '') as EmploymentStatus,
    employment_status_updated_at: row.employment_status_updated_at ?? null,
    preferred_field: String(row.preferred_field || ''),
    preferred_location: String(row.preferred_location || ''),
    availability: String(row.availability || ''),
    experience_years: String(row.experience_years || ''),
    expected_salary_rm: typeof row.expected_salary_rm === 'number' ? row.expected_salary_rm : null,
    languages: normalizeDisplayStringList(row.languages),
    portfolio_url: String(row.portfolio_url || ''),
    career_summary: String(row.career_summary || ''),
    account_consent: Boolean(row.account_consent),
    employer_preview_consent: Boolean(row.employer_preview_consent),
    completion_score: typeof row.completion_score === 'number' ? row.completion_score : 0,
    updated_at: String(row.updated_at || ''),
  };
}

/** Contract #1: Graduate/student own profile response DTO (explicit allowlist). */
export function serializeGraduateOwnProfile(row: GraduateProfile): GraduateProfile {
  return buildExplicitLegacyGraduateProfileDto(row);
}

/** Contract #2: CEDeC officer authorised graduate profile DTO (explicit allowlist, zero private fields). */
export function serializeCedecGraduateProfile(row: GraduateProfile): GraduateProfile {
  return buildExplicitLegacyGraduateProfileDto(row);
}

// ---------------------------------------------------------------------------
// 3. Contract #3: Employer Masked Graduate Preview DTO
// ---------------------------------------------------------------------------

const EMPLOYER_PREVIEW_ALIAS_KEY = randomBytes(32);

function buildOpaqueServerPreviewIdentity(
  row: Pick<GraduateProfile, 'id' | 'user_id'>
): { alias: string; opaqueId: string } {
  const digest = createHmac('sha256', EMPLOYER_PREVIEW_ALIAS_KEY)
    .update(`sahara:employer-preview:v1:${String(row.id || '')}:${String(row.user_id || '')}`)
    .digest('hex');
  return {
    alias: `Candidate #${digest.slice(0, 6).toUpperCase()}`,
    opaqueId: `preview-${digest.slice(6, 22)}`,
  };
}

/**
 * Contract #3: Employer masked graduate preview DTO.
 * Delegates to explicit allowlist `maskGraduateForEmployerPreview` with server-keyed
 * HMAC-SHA256 opaque alias and preview ID (never derived from names, emails, phones,
 * or readable seed IDs), requires BOTH `account_consent === true` AND
 * `employer_preview_consent === true`, blanks email/phone/portfolio_url, validates enums,
 * and scrubs embedded contact details and candidate identity fragments across free text.
 */
export function serializeEmployerMaskedPreview(
  row: GraduateProfile
): EmployerMaskedGraduatePreview | null {
  return maskGraduateForEmployerPreview(row, buildOpaqueServerPreviewIdentity(row));
}

// ---------------------------------------------------------------------------
// 4. Contract #4: Employer Authorised Referred Graduate Details DTO
// ---------------------------------------------------------------------------

export interface EmployerReferredGraduateDto {
  id: string;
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
  preferred_field: string;
  preferred_location: string;
  availability: string;
  experience_years: string;
  expected_salary_rm: number | null;
  languages: string[];
  portfolio_url: string;
  career_summary: string;
  is_masked_preview: false;
}

/**
 * Contract #4: Employer authorised referred graduate detail DTO.
 * Caller MUST verify authenticated employer, authoritative DB company ownership,
 * active company verification + background check + valid LOI, matching referral,
 * and graduate `account_consent === true` before invoking this serializer.
 *
 * Intentionally excludes internal ownership (`user_id`), consent metadata, newly added
 * sensitive extended columns (not auto-expanded in Step 5C.1), ALL `graduate_private_profiles`
 * fields, and any unknown DB columns.
 */
export function serializeEmployerReferredGraduate(
  row: GraduateProfile
): EmployerReferredGraduateDto {
  return {
    id: String(row.id || ''),
    full_name: String(row.full_name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    institution: String(row.institution || ''),
    faculty: String(row.faculty || ''),
    qualification_level: (row.qualification_level || '') as QualificationLevel,
    programme: String(row.programme || ''),
    graduation_year: typeof row.graduation_year === 'number' ? row.graduation_year : null,
    transcript_status: (row.transcript_status || '') as TranscriptStatus,
    technical_skills: normalizeDisplayStringList(row.technical_skills),
    practical_skills: normalizeDisplayStringList(row.practical_skills),
    soft_skills: normalizeDisplayStringList(row.soft_skills),
    fyp_title: String(row.fyp_title || ''),
    fyp_summary: String(row.fyp_summary || ''),
    fyp_not_applicable: Boolean(row.fyp_not_applicable),
    internship_org: String(row.internship_org || ''),
    internship_role: String(row.internship_role || ''),
    internship_summary: String(row.internship_summary || ''),
    internship_not_applicable: Boolean(row.internship_not_applicable),
    certifications: normalizeDisplayStringList(row.certifications),
    employment_status: (row.employment_status || '') as EmploymentStatus,
    preferred_field: String(row.preferred_field || ''),
    preferred_location: String(row.preferred_location || ''),
    availability: String(row.availability || ''),
    experience_years: String(row.experience_years || ''),
    expected_salary_rm: typeof row.expected_salary_rm === 'number' ? row.expected_salary_rm : null,
    languages: normalizeDisplayStringList(row.languages),
    portfolio_url: String(row.portfolio_url || ''),
    career_summary: String(row.career_summary || ''),
    is_masked_preview: false,
  };
}

// ---------------------------------------------------------------------------
// 5. Contracts #5, #6, #7: Role-Specific Referral Summary DTOs
// ---------------------------------------------------------------------------

function buildBaseReferralSummary(
  r: Referral,
  grad: GraduateProfile | undefined,
  comp: Company | undefined,
  includeGraduateContact: boolean
): Referral {
  const dto: Referral = {
    id: String(r.id || ''),
    graduate_id: String(r.graduate_id || ''),
    company_id: String(r.company_id || ''),
    recommended_position: String(r.recommended_position || ''),
    status: r.status as ReferralStatus,
    cedec_notes: String(r.cedec_notes || ''),
    employer_notes: String(r.employer_notes || ''),
    referred_by: String(r.referred_by || ''),
    referred_at: String(r.referred_at || ''),
    updated_at: String(r.updated_at || ''),
    graduate_name: grad?.full_name || 'Graduate Record',
    graduate_programme: grad?.programme || '',
    graduate_qualification: grad?.qualification_level || '',
    graduate_graduation_year:
      typeof grad?.graduation_year === 'number' ? grad.graduation_year : null,
    graduate_skills: normalizeDisplayStringList(grad?.technical_skills),
    graduate_fyp_title: grad?.fyp_title || '',
    graduate_internship_org: grad?.internship_org || '',
    company_name: comp?.name || 'Partner Company',
    company_sector: comp?.industry_sector || '',
    company_location: comp?.location || '',
    company_verification_status: (comp?.verification_status ||
      'pending') as CompanyVerificationStatus,
    company_loi_reference: comp?.loi_reference || '',
  };

  if (includeGraduateContact) {
    dto.graduate_email = grad?.email || '';
    dto.graduate_phone = grad?.phone || '';
  }

  return dto;
}

/** Contract #5: Graduate referral summary DTO (explicit allowlist, zero row spread). */
export function serializeGraduateReferralSummary(
  r: Referral,
  grad: GraduateProfile | undefined,
  comp: Company | undefined
): Referral {
  return buildBaseReferralSummary(r, grad, comp, false);
}

/**
 * Dedicated restricted employer referral projection (SEC-5C-002).
 * Used whenever an employer company is ineligible (pending, revoked, missing background
 * check, or invalid/placeholder LOI) OR when the referred graduate has withdrawn/lacks
 * `account_consent === true`.
 *
 * Eliminates BOTH direct (`graduate_email`, `graduate_phone`) AND indirect free-text
 * contact leakage (`cedec_notes`, `employer_notes`, `graduate_name`, `graduate_skills`,
 * `graduate_fyp_title`, `graduate_internship_org`, `recommended_position`, `graduate_programme`).
 */
function buildRestrictedEmployerReferralSummary(
  r: Referral,
  grad: GraduateProfile | undefined,
  comp: Company | undefined
): Referral {
  return {
    id: String(r.id || ''),
    graduate_id: String(r.graduate_id || ''),
    company_id: String(r.company_id || ''),
    recommended_position: scrubContactInfoFromText(String(r.recommended_position || '')),
    status: r.status as ReferralStatus,
    cedec_notes: '',
    employer_notes: '',
    referred_by: String(r.referred_by || ''),
    referred_at: String(r.referred_at || ''),
    updated_at: String(r.updated_at || ''),
    graduate_name: 'Restricted Candidate Record',
    graduate_programme: scrubContactInfoFromText(grad?.programme || ''),
    graduate_qualification: sanitizeQualificationLevelEnum(grad?.qualification_level),
    graduate_graduation_year:
      typeof grad?.graduation_year === 'number' ? grad.graduation_year : null,
    graduate_skills: [],
    graduate_fyp_title: '',
    graduate_internship_org: '',
    company_name: comp?.name || 'Partner Company',
    company_sector: comp?.industry_sector || '',
    company_location: comp?.location || '',
    company_verification_status: (comp?.verification_status ||
      'pending') as CompanyVerificationStatus,
    company_loi_reference: comp?.loi_reference || '',
  };
}

/**
 * Contract #6: Employer referral summary DTO (explicit allowlist, zero row spread).
 * Authorised referral details (including graduate contact info and notes) are disclosed
 * ONLY when `employerCompanyEligible === true` (verified + background_checked + valid LOI)
 * AND `grad.account_consent === true`. Otherwise returns the restricted projection with
 * zero direct or indirect contact leakage.
 */
export function serializeEmployerReferralSummary(
  r: Referral,
  grad: GraduateProfile | undefined,
  comp: Company | undefined,
  employerCompanyEligible: boolean
): Referral {
  const canDiscloseAuthorisedReferral = Boolean(
    employerCompanyEligible === true && grad && grad.account_consent === true
  );
  if (!canDiscloseAuthorisedReferral) {
    return buildRestrictedEmployerReferralSummary(r, grad, comp);
  }
  return buildBaseReferralSummary(r, grad, comp, true);
}

/** Contract #7: CEDeC referral summary DTO (explicit allowlist, zero row spread). */
export function serializeCedecReferralSummary(
  r: Referral,
  grad: GraduateProfile | undefined,
  comp: Company | undefined
): Referral {
  const summary = buildBaseReferralSummary(r, grad, comp, true);
  if (r.demand_id) summary.demand_id = String(r.demand_id);
  return summary;
}

// ---------------------------------------------------------------------------
// 6. Contract #8: Auth, Public User, Company, and Employer Demand DTOs
// ---------------------------------------------------------------------------

/** Contract #8a: Public user DTO (never exposes password_hash or internal DB columns). */
export function serializePublicUser(
  u: {
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    company_id?: string | null;
    pdpa_consent?: boolean;
    pdpa_consent_at?: string | null;
    is_demo?: boolean;
  },
  isDemoOverride?: boolean
): PublicUser {
  return {
    id: String(u.id || ''),
    email: String(u.email || ''),
    full_name: String(u.full_name || ''),
    role: u.role,
    company_id: u.company_id || null,
    pdpa_consent: Boolean(u.pdpa_consent),
    pdpa_consent_at: u.pdpa_consent_at || null,
    is_demo: isDemoOverride !== undefined ? Boolean(isDemoOverride) : Boolean(u.is_demo),
  };
}

/** Contract #8b: Role-specific company DTO (explicit allowlist; no `{ ...company }` spread). */
export function serializeCompanyForRole(company: Company, role: UserRole): Company {
  if (role === 'graduate') {
    return {
      id: String(company.id || ''),
      name: String(company.name || ''),
      industry_sector: String(company.industry_sector || ''),
      location: String(company.location || ''),
      contact_person: '',
      contact_email: '',
      contact_phone: '',
      verification_status: company.verification_status as CompanyVerificationStatus,
      loi_reference: String(company.loi_reference || ''),
      background_checked: Boolean(company.background_checked),
      safety_scope_notes: '',
      reviewed_by: String(company.reviewed_by || ''),
      reviewed_at: company.reviewed_at ?? null,
      revocation_reason: '',
      created_at: String(company.created_at || ''),
    };
  }

  return {
    id: String(company.id || ''),
    name: String(company.name || ''),
    industry_sector: String(company.industry_sector || ''),
    location: String(company.location || ''),
    contact_person: String(company.contact_person || ''),
    contact_email: String(company.contact_email || ''),
    contact_phone: String(company.contact_phone || ''),
    verification_status: company.verification_status as CompanyVerificationStatus,
    loi_reference: String(company.loi_reference || ''),
    background_checked: Boolean(company.background_checked),
    safety_scope_notes: String(company.safety_scope_notes || ''),
    reviewed_by: String(company.reviewed_by || ''),
    reviewed_at: company.reviewed_at ?? null,
    revocation_reason: String(company.revocation_reason || ''),
    created_at: String(company.created_at || ''),
  };
}

/** Explicit allowlist serializer for EmployerDemand records. */
export function serializeDemand(demand: EmployerDemand): EmployerDemand {
  return {
    id: String(demand.id || ''),
    company_id: String(demand.company_id || ''),
    company_name: String(demand.company_name || ''),
    job_title: String(demand.job_title || ''),
    headcount: Number(demand.headcount || 1),
    required_qualification: String(demand.required_qualification || ''),
    technical_skills: normalizeDisplayStringList(demand.technical_skills),
    expected_intake_date: String(demand.expected_intake_date || ''),
    salary_range: String(demand.salary_range || ''),
    language_requirements: String(demand.language_requirements || ''),
    ...(demand.opportunity_type ? {opportunity_type: String(demand.opportunity_type)} : {}),
    ...(demand.workplace_location ? {workplace_location: String(demand.workplace_location)} : {}),
    additional_notes: String(demand.additional_notes || ''),
    status: demand.status as DemandStatus,
    created_at: String(demand.created_at || ''),
  };
}

// ---------------------------------------------------------------------------
// 7. Contract #9: Explicit CSV Export Record Allowlist
// ---------------------------------------------------------------------------

/**
 * Contract #9: Projects a graduate record strictly to the approved CEDeC CSV export fields.
 * Guarantees that neither the 15 extended profile columns nor `graduate_private_profiles`
 * fields nor unknown future columns can ever leak into CSV exports.
 */
export function serializeGraduateForCsvExport(row: GraduateProfile): GraduateProfile {
  return buildExplicitLegacyGraduateProfileDto(row);
}

// ---------------------------------------------------------------------------
// 8. Contract #10: Explicit Analytics & Aggregate Response DTOs
// ---------------------------------------------------------------------------

export interface EmployerAnalyticsSummaryDto {
  incoming_referrals: number;
  under_review: number;
  scheduled_interviews: number;
  active_hiring_requests: number;
  verification_status: CompanyVerificationStatus;
  loi_reference: string;
}

/** Contract #10a: Employer aggregate summary DTO (zero raw profile or referral rows). */
export function serializeEmployerAnalyticsSummary(
  summary: EmployerAnalyticsSummaryDto
): EmployerAnalyticsSummaryDto {
  return {
    incoming_referrals: Number(summary.incoming_referrals || 0),
    under_review: Number(summary.under_review || 0),
    scheduled_interviews: Number(summary.scheduled_interviews || 0),
    active_hiring_requests: Number(summary.active_hiring_requests || 0),
    verification_status: summary.verification_status as CompanyVerificationStatus,
    loi_reference: String(summary.loi_reference || ''),
  };
}

/** Contract #10b: CEDeC institutional aggregate analytics DTO (zero raw profile objects). */
export function serializeCedecAnalytics(summary: AnalyticsSummary): AnalyticsSummary {
  return {
    total_graduates: Number(summary.total_graduates || 0),
    seeking_employment: Number(summary.seeking_employment || 0),
    employed_in_field: Number(summary.employed_in_field || 0),
    employed_outside_field: Number(summary.employed_outside_field || 0),
    self_employed_gig: Number(summary.self_employed_gig || 0),
    continuing_studies: Number(summary.continuing_studies || 0),
    status_unconfirmed: Number(summary.status_unconfirmed || 0),
    profiles_requiring_updates: Number(summary.profiles_requiring_updates || 0),
    active_referrals: Number(summary.active_referrals || 0),
    placed_referrals: Number(summary.placed_referrals || 0),
    verified_companies: Number(summary.verified_companies || 0),
    pending_companies: Number(summary.pending_companies || 0),
    revoked_companies: Number(summary.revoked_companies || 0),
    open_employer_requests: Number(summary.open_employer_requests || 0),
    cohort_breakdown: (summary.cohort_breakdown || []).map((c) => ({
      year: String(c.year),
      total: Number(c.total || 0),
      employed_or_gig: Number(c.employed_or_gig || 0),
      seeking: Number(c.seeking || 0),
    })),
    qualification_breakdown: (summary.qualification_breakdown || []).map((q) => ({
      level: String(q.level),
      count: Number(q.count || 0),
    })),
    status_breakdown: (summary.status_breakdown || []).map((s) => ({
      status: String(s.status),
      count: Number(s.count || 0),
    })),
  };
}

// ---------------------------------------------------------------------------
// 9. Reusable Server-Side Private Profile Ownership & Client-Safe Serializer
//    (Section 9: Prepared & tested now; public HTTP endpoints remain INACTIVE)
// ---------------------------------------------------------------------------

export interface PrivateProfileOwnerClientDto {
  graduate_id: string;
  professional_references: ProfessionalReferenceEntry[];
  has_profile_photo: boolean;
  resume_preferences: ResumePreferences;
  updated_at: string;
}

export interface PrivateProfileOwnershipContext {
  authenticatedUserId: string;
  authenticatedRole: UserRole | string;
  targetGraduateId: string;
  profileOwnerUserId: string;
}

/**
 * Enforces strict server-side ownership for `public.graduate_private_profiles`.
 * Because the backend connects with privileged service-role credentials, database RLS
 * alone is not sufficient; every future private profile operation MUST pass this check.
 */
export function verifyPrivateProfileOwnership(
  context: PrivateProfileOwnershipContext,
  privateRecord?: Pick<GraduatePrivateProfile, 'graduate_id' | 'user_id'> | null
): { allowed: boolean; reason?: string } {
  if (context.authenticatedRole !== 'graduate') {
    return {
      allowed: false,
      reason: 'Only the authenticated graduate/student account owner may access private resume data.',
    };
  }
  if (!context.authenticatedUserId || !context.targetGraduateId || !context.profileOwnerUserId) {
    return {
      allowed: false,
      reason: 'Incomplete ownership context for private profile access.',
    };
  }
  if (context.profileOwnerUserId !== context.authenticatedUserId) {
    return {
      allowed: false,
      reason: 'Authenticated user does not own the requested graduate profile.',
    };
  }
  if (privateRecord) {
    if (
      privateRecord.user_id !== context.authenticatedUserId ||
      privateRecord.graduate_id !== context.targetGraduateId
    ) {
      return {
        allowed: false,
        reason: 'Private profile record ownership does not match the authenticated graduate.',
      };
    }
  }
  return { allowed: true };
}

/**
 * Browser-safe serializer for `graduate_private_profiles` strictly for the verified owner.
 * - Returns `null` for any non-owner or non-graduate caller.
 * - NEVER exposes raw `profile_photo_path` storage paths to browser clients (even the owner).
 * - Uses explicit field allowlists for `professional_references` and `resume_preferences`.
 */
export function serializePrivateProfileForOwnerClient(
  privateRecord: GraduatePrivateProfile | null | undefined,
  context: PrivateProfileOwnershipContext
): PrivateProfileOwnerClientDto | null {
  if (!privateRecord) {
    return null;
  }
  const ownership = verifyPrivateProfileOwnership(context, privateRecord);
  if (!ownership.allowed) {
    return null;
  }

  return {
    graduate_id: String(privateRecord.graduate_id || ''),
    professional_references: Array.isArray(privateRecord.professional_references)
      ? privateRecord.professional_references
          .filter((item) => item && typeof item === 'object')
          .map(serializeProfessionalReferenceItem)
      : [],
    has_profile_photo:
      typeof privateRecord.profile_photo_path === 'string' &&
      privateRecord.profile_photo_path.trim().length > 0,
    resume_preferences: normalizeResumePreferences(privateRecord.resume_preferences),
    updated_at: String(privateRecord.updated_at || ''),
  };
}

// ---------------------------------------------------------------------------
// 10. Step 5C.2 Owner-Only Extended Profile & Private Reference Contracts
// ---------------------------------------------------------------------------

export const EXTENDED_PROFILE_ALLOWED_KEYS = [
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

const EXTENDED_PROFILE_ALLOWED_SET = new Set<string>(EXTENDED_PROFILE_ALLOWED_KEYS);

const TRUSTED_NESTED_KEYS_BY_ARRAY: Record<string, ReadonlySet<string>> = {
  other_links: new Set(['id', 'label', 'url']),
  additional_education: new Set([
    'id',
    'institution',
    'qualification',
    'programme',
    'start_month',
    'end_month',
    'is_current',
    'cgpa',
    'cgpa_scale',
    'relevant_coursework',
    'academic_honours',
  ]),
  work_experiences: new Set([
    'id',
    'organisation',
    'position',
    'experience_type',
    'location',
    'start_month',
    'end_month',
    'is_current',
    'description',
    'highlights',
  ]),
  projects: new Set([
    'id',
    'title',
    'role',
    'category',
    'start_month',
    'end_month',
    'is_ongoing',
    'description',
    'technologies',
    'url',
    'highlights',
  ]),
  activities_awards: new Set([
    'id',
    'title',
    'category',
    'organisation',
    'role',
    'start_month',
    'end_month',
    'is_ongoing',
    'description',
    'achievement',
  ]),
  detailed_certifications: new Set([
    'id',
    'name',
    'issuer',
    'issue_month',
    'expiry_month',
    'credential_id',
    'credential_url',
  ]),
  professional_references: new Set([
    'id',
    'name',
    'position',
    'organisation',
    'relationship',
    'email',
    'phone',
    'consent_attested',
    'consent_attested_at',
  ]),
};

export interface GraduateExtendedOwnerDto extends Required<ExtendedGraduateProfileFields> {
  updated_at: string;
}

/**
 * Explicit owner-only serializer for the 15 extended profile fields.
 * Zero object spreading; never includes user_id, legacy fields, private references,
 * profile_photo_path, resume_preferences, or unknown DB columns.
 */
export function serializeGraduateExtendedForOwner(
  row: Partial<ExtendedGraduateProfileFields> & { updated_at?: string | null }
): GraduateExtendedOwnerDto {
  return {
    academic_stage: (row.academic_stage ?? null) as AcademicStage | null,
    opportunity_preference: (row.opportunity_preference ?? null) as OpportunityPreference | null,
    expected_graduation_month:
      typeof row.expected_graduation_month === 'string' && row.expected_graduation_month.trim()
        ? row.expected_graduation_month.trim()
        : null,
    cgpa: typeof row.cgpa === 'number' && Number.isFinite(row.cgpa) ? row.cgpa : null,
    cgpa_scale:
      typeof row.cgpa_scale === 'number' && Number.isFinite(row.cgpa_scale)
        ? row.cgpa_scale
        : null,
    headline: String(row.headline || ''),
    current_location: String(row.current_location || ''),
    linkedin_url: String(row.linkedin_url || ''),
    github_url: String(row.github_url || ''),
    other_links: Array.isArray(row.other_links)
      ? (row.other_links as OtherProfessionalLink[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeOtherLinkItem)
      : [],
    additional_education: Array.isArray(row.additional_education)
      ? (row.additional_education as AdditionalEducationEntry[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeAdditionalEducationItem)
      : [],
    work_experiences: Array.isArray(row.work_experiences)
      ? (row.work_experiences as WorkExperienceEntry[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeWorkExperienceItem)
      : [],
    projects: Array.isArray(row.projects)
      ? (row.projects as ProjectEntry[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeProjectItem)
      : [],
    activities_awards: Array.isArray(row.activities_awards)
      ? (row.activities_awards as ActivityAwardEntry[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeActivityAwardItem)
      : [],
    detailed_certifications: Array.isArray(row.detailed_certifications)
      ? (row.detailed_certifications as DetailedCertificationEntry[])
          .filter((item) => item && typeof item === 'object')
          .map(serializeDetailedCertificationItem)
      : [],
    updated_at: String(row.updated_at || ''),
  };
}

export interface PrivateReferencesOwnerDto {
  references: ProfessionalReferenceEntry[];
  updated_at: string | null;
}

/**
 * Explicit owner-only serializer for private professional references.
 * Never exposes `profile_photo_path`, `resume_preferences`, `user_id`, or unknown columns.
 */
export function serializePrivateReferencesForOwner(
  privateRecord: GraduatePrivateProfile | null | undefined
): PrivateReferencesOwnerDto {
  if (!privateRecord) {
    return {
      references: [],
      updated_at: null,
    };
  }
  return {
    references: Array.isArray(privateRecord.professional_references)
      ? privateRecord.professional_references
          .filter((item) => item && typeof item === 'object')
          .map(serializeProfessionalReferenceItem)
      : [],
    updated_at: privateRecord.updated_at ? String(privateRecord.updated_at) : null,
  };
}

/**
 * Validates top-level keys on `PATCH /api/graduates/:id/extended`.
 * Rejects protected, private, legacy, and unknown properties without echoing untrusted key names.
 */
export function validateExtendedPatchBodyKeys(
  body: unknown
): PayloadKeyValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Extended profile update payload must be a valid JSON object.' };
  }

  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (record[key] === undefined) continue;
    if (EXTENDED_PROFILE_ALLOWED_SET.has(key)) continue;

    if (
      PROTECTED_FORBIDDEN_MUTATION_KEYS.has(key) ||
      PROTECTED_READONLY_PROFILE_ECHO_KEYS.has(key)
    ) {
      return {
        valid: false,
        error: 'One or more protected or private fields cannot be modified via this endpoint.',
      };
    }

    if (GRADUATE_EDITABLE_LEGACY_SET.has(key)) {
      return {
        valid: false,
        error: 'Core profile fields must be updated through the main profile endpoint.',
      };
    }

    return {
      valid: false,
      error: 'One or more unsupported extended profile fields are not permitted.',
    };
  }

  return { valid: true };
}

/**
 * Validates top-level keys on `PATCH /api/graduates/:id/references`.
 * Accepts ONLY `{ professional_references: [...] }`; rejects `profile_photo_path`,
 * `resume_preferences`, ownership fields, and unknown properties without echoing key names.
 */
export function validatePrivateReferencesPatchBodyKeys(
  body: unknown
): PayloadKeyValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Professional references payload must be a valid JSON object.' };
  }

  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (record[key] === undefined) continue;
    if (key === 'professional_references') continue;

    if (
      key === 'profile_photo_path' ||
      key === 'resume_preferences' ||
      key === 'graduate_id' ||
      key === 'user_id' ||
      key === 'updated_at' ||
      PROTECTED_FORBIDDEN_MUTATION_KEYS.has(key)
    ) {
      return {
        valid: false,
        error: 'Only professional references may be updated via this endpoint.',
      };
    }

    return {
      valid: false,
      error: 'One or more unsupported fields are not permitted in the references payload.',
    };
  }

  if (!Object.prototype.hasOwnProperty.call(record, 'professional_references')) {
    return {
      valid: false,
      field: 'professional_references',
      error: 'Professional references must be provided as a list.',
    };
  }

  return { valid: true };
}

export interface ResumePreferencesOwnerDto {
  preferences: ResumePreferences;
  updated_at: string | null;
  status: StoredResumePreferencesStatus;
  stored_schema_version: number | null;
}

/**
 * Explicit owner-only serializer for `graduate_private_profiles.resume_preferences`.
 * Never exposes `professional_references`, `profile_photo_path`, `user_id`, or unknown columns.
 * Distinguishes unsaved defaults, saved preferences, recovered preferences, and unsupported
 * future-version stored preferences without mutating the database on read.
 * Returns the existing private row's `updated_at` timestamp (or `null` when no row exists)
 * so the client can supply a faithful optimistic-concurrency baseline on subsequent saves.
 */
export function serializeResumePreferencesForOwner(
  privateRecord:
    | {
        resume_preferences?: unknown;
        updated_at?: string | null;
      }
    | null
    | undefined,
  fallbackLanguage: ResumeLanguage = 'en'
): ResumePreferencesOwnerDto {
  const inspected = inspectStoredResumePreferences(
    privateRecord?.resume_preferences,
    fallbackLanguage
  );

  return {
    preferences: inspected.preferences,
    updated_at:
      privateRecord && privateRecord.updated_at
        ? String(privateRecord.updated_at)
        : null,
    status: inspected.status,
    stored_schema_version: inspected.storedSchemaVersion,
  };
}

/**
 * Validates top-level keys on `PATCH /api/graduates/:id/resume-preferences`.
 * Accepts ONLY `{ preferences: { ... }, expected_updated_at?: string | null }`; rejects
 * `professional_references`, `profile_photo_path`, ownership fields, server timestamps,
 * null/missing preferences, malformed concurrency tokens, and unknown properties without
 * echoing untrusted key names.
 */
export function validateResumePreferencesPatchBodyKeys(
  body: unknown
): PayloadKeyValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Resume preferences payload must be a valid JSON object.' };
  }

  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (record[key] === undefined) continue;
    if (key === 'preferences' || key === 'expected_updated_at') continue;

    if (
      key === 'professional_references' ||
      key === 'profile_photo_path' ||
      key === 'graduate_id' ||
      key === 'user_id' ||
      key === 'updated_at' ||
      PROTECTED_FORBIDDEN_MUTATION_KEYS.has(key)
    ) {
      return {
        valid: false,
        error: 'Only resume design preferences may be updated via this endpoint.',
      };
    }

    return {
      valid: false,
      error: 'One or more unsupported fields are not permitted in the resume preferences payload.',
    };
  }

  if (
    !Object.prototype.hasOwnProperty.call(record, 'preferences') ||
    !record.preferences ||
    typeof record.preferences !== 'object' ||
    Array.isArray(record.preferences)
  ) {
    return {
      valid: false,
      field: 'resume_preferences',
      error: 'A complete resume preferences object must be provided.',
    };
  }

  if (
    !Object.prototype.hasOwnProperty.call(record, 'expected_updated_at') ||
    record.expected_updated_at === undefined
  ) {
    return {
      valid: false,
      field: 'expected_updated_at',
      error:
        'A concurrency baseline timestamp (expected_updated_at, or null when no record exists yet) is required to save resume preferences.',
    };
  }

  if (record.expected_updated_at !== null) {
    const rawExpected = record.expected_updated_at;
    if (
      typeof rawExpected !== 'string' ||
      rawExpected.trim().length < 10 ||
      rawExpected.length > 64 ||
      /[\r\n\0]/.test(rawExpected) ||
      Number.isNaN(Date.parse(rawExpected))
    ) {
      return {
        valid: false,
        field: 'expected_updated_at',
        error: 'Invalid concurrency timestamp provided for resume preferences update.',
      };
    }
  }

  return { valid: true };
}

const TRUSTED_RESUME_PREF_KEYS = new Set<string>([
  'schema_version',
  'template_id',
  'color_theme',
  'font_preset',
  'page_size',
  'layout',
  'section_order',
  'section_visibility',
  'language',
  'show_photo',
  'show_sahara_branding',
  'reference_display_mode',
  'spacing',
]);

const TRUSTED_RESUME_SECTION_SET = new Set<string>(RESUME_SECTION_IDS);

/**
 * Sanitises validation error payloads so untrusted property names or user-supplied
 * identifiers are never echoed back in API responses, while preserving trusted field
 * paths for frontend inline form error mapping.
 */
export function sanitizeTrustedValidationError(
  error: string | undefined,
  field: string | undefined,
  scope: 'extended' | 'references' | 'preferences'
): { error: string; field?: string } {
  let safeError = error || 'Please check the highlighted profile fields and try again.';

  if (/Unexpected (extended profile |resume preference )?field/i.test(safeError)) {
    safeError = 'One or more unsupported fields are not permitted.';
  } else if (/Duplicate .* ID/i.test(safeError)) {
    safeError = 'Duplicate entry identifier detected. Each record must have a unique ID.';
  } else if (/Unknown section/i.test(safeError)) {
    safeError = 'Resume preferences contain an unsupported section identifier.';
  }

  let safeField: string | undefined;
  if (typeof field === 'string' && field.trim()) {
    const f = field.trim();
    if (scope === 'extended' && EXTENDED_PROFILE_ALLOWED_SET.has(f)) {
      safeField = f;
    } else if (scope === 'references' && f === 'professional_references') {
      safeField = f;
    } else if (scope === 'preferences') {
      if (f === 'resume_preferences') {
        safeField = f;
      } else {
        const prefMatch = /^resume_preferences\.([a-z_]+)(?:\.([a-z_]+))?$/.exec(f);
        if (prefMatch) {
          const [, prefKey, nestedSection] = prefMatch;
          if (TRUSTED_RESUME_PREF_KEYS.has(prefKey)) {
            if (!nestedSection) {
              safeField = f;
            } else if (
              prefKey === 'section_visibility' &&
              TRUSTED_RESUME_SECTION_SET.has(nestedSection)
            ) {
              safeField = f;
            }
          }
        }
      }
    } else {
      const match = /^([a-z_]+)\[(\d+)\](?:\.([a-z_]+))?$/.exec(f);
      if (match) {
        const [, rootKey, , nestedKey] = match;
        const allowedRoot =
          scope === 'references'
            ? rootKey === 'professional_references'
            : EXTENDED_PROFILE_ALLOWED_SET.has(rootKey) &&
              Boolean(TRUSTED_NESTED_KEYS_BY_ARRAY[rootKey]);
        if (allowedRoot) {
          if (!nestedKey) {
            safeField = f;
          } else if (TRUSTED_NESTED_KEYS_BY_ARRAY[rootKey]?.has(nestedKey)) {
            safeField = f;
          }
        }
      }
    }
  }

  return safeField ? { error: safeError, field: safeField } : { error: safeError };
}

export interface ReconcileRefereeConsentResult {
  valid: boolean;
  references?: ProfessionalReferenceEntry[];
  error?: string;
  field?: string;
}

function isSameRefereeMaterialIdentity(
  a: ProfessionalReferenceEntry,
  b: ProfessionalReferenceEntry
): boolean {
  return (
    a.name.trim() === b.name.trim() &&
    a.position.trim() === b.position.trim() &&
    a.organisation.trim() === b.organisation.trim() &&
    a.relationship.trim() === b.relationship.trim() &&
    a.email.trim().toLowerCase() === b.email.trim().toLowerCase() &&
    a.phone.trim() === b.phone.trim()
  );
}

/**
 * Enforces server-controlled referee consent attestation rules:
 * - Only actual Boolean `true` is accepted for `consent_attested`.
 * - Clients cannot fabricate or backdate `consent_attested_at` timestamps.
 * - Unchanged existing references preserve valid existing server-generated timestamps.
 * - New references or references with material identity/contact changes require fresh
 *   confirmation (`consent_attested: true` with cleared/omitted `consent_attested_at`)
 *   and receive a fresh server-generated timestamp.
 */
export function reconcileRefereeConsentAttestations(
  incomingRefs: ProfessionalReferenceEntry[],
  existingRefs: ProfessionalReferenceEntry[],
  nowIso: string
): ReconcileRefereeConsentResult {
  const existingById = new Map<string, ProfessionalReferenceEntry>();
  for (const item of existingRefs) {
    if (item && typeof item.id === 'string') {
      existingById.set(item.id, item);
    }
  }

  const out: ProfessionalReferenceEntry[] = [];
  for (let i = 0; i < incomingRefs.length; i++) {
    const incoming = incomingRefs[i];
    const prefix = `professional_references[${i}]`;

    if (incoming.consent_attested !== true) {
      return {
        valid: false,
        field: `${prefix}.consent_attested`,
        error:
          'You must confirm that this referee has given permission before storing their details.',
      };
    }

    const existing = existingById.get(incoming.id);
    const incomingTimestamp =
      typeof incoming.consent_attested_at === 'string' && incoming.consent_attested_at.trim()
        ? incoming.consent_attested_at.trim()
        : null;

    if (!existing) {
      // New referee: reject any client-supplied timestamp to prevent fabrication
      if (incomingTimestamp !== null) {
        return {
          valid: false,
          field: `${prefix}.consent_attested_at`,
          error:
            'Consent attestation timestamps are generated automatically by the server and cannot be set manually.',
        };
      }
      out.push({
        ...serializeProfessionalReferenceItem(incoming),
        consent_attested: true,
        consent_attested_at: nowIso,
      });
      continue;
    }

    const unchanged = isSameRefereeMaterialIdentity(incoming, existing);
    const existingTimestamp =
      existing.consent_attested === true &&
      typeof existing.consent_attested_at === 'string' &&
      existing.consent_attested_at.trim().length > 0
        ? existing.consent_attested_at.trim()
        : null;

    if (unchanged) {
      if (incomingTimestamp !== null && incomingTimestamp !== existingTimestamp) {
        return {
          valid: false,
          field: `${prefix}.consent_attested_at`,
          error:
            'Consent attestation timestamps are managed by the server and cannot be modified manually.',
        };
      }
      out.push({
        ...serializeProfessionalReferenceItem(incoming),
        consent_attested: true,
        consent_attested_at: existingTimestamp || nowIso,
      });
      continue;
    }

    // Material referee identity or contact details changed: require fresh confirmation
    // (client must clear previous consent_attested_at after re-confirming consent)
    if (incomingTimestamp !== null) {
      return {
        valid: false,
        field: `${prefix}.consent_attested`,
        error:
          'Referee details have changed. Please re-confirm that this referee has given permission before saving.',
      };
    }

    out.push({
      ...serializeProfessionalReferenceItem(incoming),
      consent_attested: true,
      consent_attested_at: nowIso,
    });
  }

  return { valid: true, references: out };
}
