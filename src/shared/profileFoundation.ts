import {
  containsSensitiveIdData,
  GRADUATION_YEAR_MAX,
  GRADUATION_YEAR_MIN,
  isStandardAvailability,
  isStandardExperienceYears,
  maskEmail,
  maskPhone,
  normalizeDisplayStringList,
  sanitizeEmploymentStatusEnum,
  sanitizeQualificationLevelEnum,
  sanitizeTranscriptStatusEnum,
  scrubContactInfoFromText,
  validatePortfolioUrl,
} from './logic.ts';
import {
  ACADEMIC_STAGE_VALUES,
  ACTIVITY_AWARD_CATEGORIES,
  CEDEC_PROFILE_ALLOWLIST,
  CURRENT_RESUME_PREFERENCES_VERSION,
  EMPLOYER_MASKED_PROFILE_ALLOWLIST,
  EMPLOYER_REFERRAL_PROFILE_ALLOWLIST,
  EXTENDED_FIELD_MAX_LENGTHS,
  MAX_EXTENDED_PROFILE_PAYLOAD_BYTES,
  MAX_PRIVATE_PROFILE_PAYLOAD_BYTES,
  NESTED_LIST_LIMITS,
  OPPORTUNITY_PREFERENCE_VALUES,
  OWNER_PROFILE_ALLOWLIST,
  PRIVATE_PHOTO_STORAGE_CONTRACT,
  PROJECT_CATEGORIES,
  RESUME_COLOR_THEMES,
  RESUME_FONT_PRESETS,
  RESUME_LANGUAGES,
  RESUME_LAYOUTS,
  RESUME_PAGE_SIZES,
  RESUME_REFERENCE_DISPLAY_MODES,
  RESUME_SECTION_IDS,
  RESUME_SPACING_PRESETS,
  RESUME_TEMPLATE_IDS,
  STRUCTURED_ARRAY_LIMITS,
  WORK_EXPERIENCE_TYPES,
  type AcademicStage,
  type ActivityAwardCategory,
  type ActivityAwardEntry,
  type AdditionalEducationEntry,
  type DetailedCertificationEntry,
  type ExtendedGraduateProfile,
  type ExtendedGraduateProfileFields,
  type GraduatePrivateProfile,
  type OpportunityPreference,
  type OtherProfessionalLink,
  type ProfessionalReferenceEntry,
  type ProfileViewerRole,
  type ProjectCategory,
  type ProjectEntry,
  type ResumeColorTheme,
  type ResumeFontPreset,
  type ResumeLanguage,
  type ResumeLayout,
  type ResumePageSize,
  type ResumePreferences,
  type ResumeReferenceDisplayMode,
  type ResumeSectionId,
  type ResumeSpacingPreset,
  type ResumeTemplateId,
  type WorkExperienceEntry,
  type WorkExperienceType,
} from './profileContracts.ts';
import {
  createCanonicalDefaultPreferences,
  normalizeCanonicalSectionOrder,
  resolveEffectiveResumePreferences,
} from './resumeTemplateDefaults.ts';

/**
 * SaHARA — Step 5B.2 Isolated Profile Validation, Normalisation & Redaction Utilities
 *
 * Strictly isolated from active registration and profile update endpoints until
 * Step 5B.3 migration verification and subsequent activation steps.
 */

export interface ValidationResult<T> {
  valid: boolean;
  value?: T;
  error?: string;
  field?: string;
}

const ACADEMIC_STAGE_SET = new Set<string>(ACADEMIC_STAGE_VALUES);
const OPPORTUNITY_PREFERENCE_SET = new Set<string>(OPPORTUNITY_PREFERENCE_VALUES);
const WORK_EXPERIENCE_TYPE_SET = new Set<string>(WORK_EXPERIENCE_TYPES);
const PROJECT_CATEGORY_SET = new Set<string>(PROJECT_CATEGORIES);
const ACTIVITY_CATEGORY_SET = new Set<string>(ACTIVITY_AWARD_CATEGORIES);
const RESUME_TEMPLATE_SET = new Set<string>(RESUME_TEMPLATE_IDS);
const RESUME_COLOR_SET = new Set<string>(RESUME_COLOR_THEMES);
const RESUME_FONT_SET = new Set<string>(RESUME_FONT_PRESETS);
const RESUME_PAGE_SIZE_SET = new Set<string>(RESUME_PAGE_SIZES);
const RESUME_LAYOUT_SET = new Set<string>(RESUME_LAYOUTS);
const RESUME_LANGUAGE_SET = new Set<string>(RESUME_LANGUAGES);
const RESUME_REF_MODE_SET = new Set<string>(RESUME_REFERENCE_DISPLAY_MODES);
const RESUME_SPACING_SET = new Set<string>(RESUME_SPACING_PRESETS);
const RESUME_SECTION_SET = new Set<string>(RESUME_SECTION_IDS);

const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ENTRY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findUnexpectedKeys(obj: Record<string, unknown>, allowedKeys: ReadonlySet<string>): string[] {
  return Object.keys(obj).filter((k) => !allowedKeys.has(k));
}

export function measureJsonByteLength(payload: unknown): number {
  try {
    const serialized = JSON.stringify(payload);
    if (typeof serialized !== 'string') return 0;
    return new TextEncoder().encode(serialized).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function createEmptyExtendedProfileFields(): Required<ExtendedGraduateProfileFields> {
  return {
    academic_stage: null,
    opportunity_preference: null,
    expected_graduation_month: null,
    cgpa: null,
    cgpa_scale: null,
    headline: '',
    current_location: '',
    linkedin_url: '',
    github_url: '',
    other_links: [],
    additional_education: [],
    work_experiences: [],
    projects: [],
    activities_awards: [],
    detailed_certifications: [],
  };
}

function validateStrictString(
  raw: unknown,
  field: string,
  label: string,
  maxLength: number,
  required: boolean
): ValidationResult<string> {
  if (raw === undefined || raw === null) {
    if (required) {
      return { valid: false, field, error: `${label} is required.` };
    }
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, field, error: `${label} must be a text value.` };
  }
  const trimmed = raw.trim();
  if (required && trimmed.length === 0) {
    return { valid: false, field, error: `${label} is required.` };
  }
  if (trimmed.length > maxLength) {
    return {
      valid: false,
      field,
      error: `${label} must be ${maxLength.toLocaleString('en-US')} characters or fewer.`,
    };
  }
  return { valid: true, value: trimmed };
}

function validateEntryId(raw: unknown, field: string): ValidationResult<string> {
  if (typeof raw !== 'string' || !ENTRY_ID_RE.test(raw.trim())) {
    return {
      valid: false,
      field,
      error: 'Each structured entry must have a valid stable ID (letters, numbers, hyphens, or underscores).',
    };
  }
  return { valid: true, value: raw.trim() };
}

function validateStringList(
  raw: unknown,
  field: string,
  label: string,
  maxItems: number,
  maxItemLength: number
): ValidationResult<string[]> {
  if (raw === undefined || raw === null) {
    return { valid: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { valid: false, field, error: `${label} must be provided as a list of text entries.` };
  }
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { valid: false, field, error: `${label} must contain only text entries.` };
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxItemLength) {
      return {
        valid: false,
        field,
        error: `Each entry in ${label.toLowerCase()} must be ${maxItemLength} characters or fewer.`,
      };
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  if (cleaned.length > maxItems) {
    return { valid: false, field, error: `${label} cannot exceed ${maxItems} items.` };
  }
  return { valid: true, value: cleaned };
}

// ---------------------------------------------------------------------------
// 1. Primitive & Academic Validators
// ---------------------------------------------------------------------------

export function validateYearMonth(
  raw: unknown,
  field: string,
  label: string,
  required: boolean
): ValidationResult<string | null> {
  if (raw === undefined || raw === null || raw === '') {
    if (required) {
      return { valid: false, field, error: `${label} is required (YYYY-MM).` };
    }
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, field, error: `${label} must be formatted as YYYY-MM.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return required
      ? { valid: false, field, error: `${label} is required (YYYY-MM).` }
      : { valid: true, value: null };
  }
  const match = YEAR_MONTH_RE.exec(trimmed);
  if (!match) {
    return { valid: false, field, error: `${label} must use valid YYYY-MM format (for example, 2026-06).` };
  }
  const year = Number(match[1]);
  if (year < GRADUATION_YEAR_MIN || year > GRADUATION_YEAR_MAX) {
    return {
      valid: false,
      field,
      error: `${label} year must be between ${GRADUATION_YEAR_MIN} and ${GRADUATION_YEAR_MAX}.`,
    };
  }
  return { valid: true, value: trimmed };
}

function validateChronologicalOrder(
  startMonth: string | null,
  endMonth: string | null,
  isCurrentOrOngoing: boolean,
  field: string,
  label: string
): ValidationResult<null> {
  if (isCurrentOrOngoing && endMonth !== null) {
    return {
      valid: false,
      field,
      error: `${label} cannot specify an end date when marked as current or ongoing.`,
    };
  }
  if (startMonth && endMonth && endMonth < startMonth) {
    return {
      valid: false,
      field,
      error: `${label} end date cannot be earlier than its start date.`,
    };
  }
  return { valid: true, value: null };
}

export function validateAcademicStage(raw: unknown): ValidationResult<AcademicStage | null> {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string' || !ACADEMIC_STAGE_SET.has(raw.trim())) {
    return {
      valid: false,
      field: 'academic_stage',
      error: 'Please select a valid academic stage.',
    };
  }
  return { valid: true, value: raw.trim() as AcademicStage };
}

export function validateOpportunityPreference(
  raw: unknown
): ValidationResult<OpportunityPreference | null> {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string' || !OPPORTUNITY_PREFERENCE_SET.has(raw.trim())) {
    return {
      valid: false,
      field: 'opportunity_preference',
      error: 'Please select a valid opportunity preference.',
    };
  }
  return { valid: true, value: raw.trim() as OpportunityPreference };
}

const STRICT_CGPA_DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

export interface CgpaValidationOptions {
  /**
   * When true (default), accepts ordinary decimal numeric strings (e.g. "3.65")
   * and empty string "" for frontend form compatibility.
   * When false (strict JSON API mode), accepts only JSON numbers or null/undefined.
   */
  allowNumericStrings?: boolean;
}

function parseStrictCgpaMember(
  raw: unknown,
  allowNumericStrings: boolean
): { ok: true; num: number; rawDecimalDigits: number } | { ok: false } {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { ok: false };
    return { ok: true, num: raw, rawDecimalDigits: 0 };
  }
  if (typeof raw === 'string') {
    if (!allowNumericStrings) return { ok: false };
    // Reject whitespace-only strings, leading/trailing spaces, hex (0x), binary (0b),
    // octal (0o), scientific notation (1e1), plus signs (+3.5), and bare dots (.5 / 3.)
    if (!STRICT_CGPA_DECIMAL_RE.test(raw)) {
      return { ok: false };
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) return { ok: false };
    const decPart = raw.split('.')[1];
    return { ok: true, num, rawDecimalDigits: decPart ? decPart.length : 0 };
  }
  // Explicitly reject booleans, arrays ([] / [3.5]), plain/boxed objects, symbols, functions
  return { ok: false };
}

export function validateCgpaPair(
  rawCgpa: unknown,
  rawScale: unknown,
  fieldPrefix = '',
  options: CgpaValidationOptions = {}
): ValidationResult<{ cgpa: number | null; cgpa_scale: number | null }> {
  const cgpaField = fieldPrefix ? `${fieldPrefix}.cgpa` : 'cgpa';
  const scaleField = fieldPrefix ? `${fieldPrefix}.cgpa_scale` : 'cgpa_scale';
  const allowNumericStrings = options.allowNumericStrings !== false;

  const isEmpty = (v: unknown) =>
    v === undefined || v === null || (allowNumericStrings && v === '');

  const cgpaEmpty = isEmpty(rawCgpa);
  const scaleEmpty = isEmpty(rawScale);

  if (cgpaEmpty && scaleEmpty) {
    return { valid: true, value: { cgpa: null, cgpa_scale: null } };
  }

  // Validate non-empty members' types and syntax BEFORE pair-presence checks so
  // malformed single-member payloads (e.g. { cgpa: [] }) always fail with a type error on that field.
  const parsedCgpa = cgpaEmpty ? null : parseStrictCgpaMember(rawCgpa, allowNumericStrings);
  if (parsedCgpa && !parsedCgpa.ok) {
    return {
      valid: false,
      field: cgpaField,
      error: 'CGPA and grading scale must be valid numbers.',
    };
  }

  const parsedScale = scaleEmpty ? null : parseStrictCgpaMember(rawScale, allowNumericStrings);
  if (parsedScale && !parsedScale.ok) {
    return {
      valid: false,
      field: scaleField,
      error: 'CGPA and grading scale must be valid numbers.',
    };
  }

  if (cgpaEmpty !== scaleEmpty) {
    return {
      valid: false,
      field: scaleEmpty ? scaleField : cgpaField,
      error: 'Please provide both CGPA and its grading scale together (for example, 3.65 out of 4.00).',
    };
  }

  const cgpa = parsedCgpa!.num;
  const scale = parsedScale!.num;

  const hasTooManyDecimals = (num: number, rawDecimalDigits: number): boolean => {
    if (rawDecimalDigits > 2) return true;
    return Math.abs(num * 100 - Math.round(num * 100)) > 1e-6;
  };
  if (hasTooManyDecimals(cgpa, parsedCgpa!.rawDecimalDigits)) {
    return {
      valid: false,
      field: cgpaField,
      error: 'CGPA may include up to 2 decimal places (for example, 3.65).',
    };
  }
  if (hasTooManyDecimals(scale, parsedScale!.rawDecimalDigits)) {
    return {
      valid: false,
      field: scaleField,
      error: 'Grading scale may include up to 2 decimal places (for example, 4.00).',
    };
  }
  if (scale <= 0 || scale > 100) {
    return {
      valid: false,
      field: scaleField,
      error: 'Grading scale must be greater than 0 and no more than 100.',
    };
  }
  if (cgpa < 0) {
    return { valid: false, field: cgpaField, error: 'CGPA cannot be negative.' };
  }
  if (cgpa > scale) {
    return {
      valid: false,
      field: cgpaField,
      error: 'CGPA cannot exceed its selected grading scale.',
    };
  }

  return {
    valid: true,
    value: {
      cgpa: Math.round(cgpa * 100) / 100,
      cgpa_scale: Math.round(scale * 100) / 100,
    },
  };
}

function validateSafeWebUrl(
  raw: unknown,
  field: string,
  label: string,
  maxLength: number,
  required: boolean
): ValidationResult<string> {
  const strCheck = validateStrictString(raw, field, label, maxLength, required);
  if (!strCheck.valid) return strCheck;
  const val = strCheck.value!;
  if (!val) return { valid: true, value: '' };

  const urlCheck = validatePortfolioUrl(val);
  if (!urlCheck.valid) {
    return { valid: false, field, error: urlCheck.error || `${label} must be a valid http(s) URL.` };
  }
  if (urlCheck.normalized.length > maxLength) {
    return {
      valid: false,
      field,
      error: `${label} must be ${maxLength} characters or fewer.`,
    };
  }
  return { valid: true, value: urlCheck.normalized };
}

// ---------------------------------------------------------------------------
// 2. Private Profile Photograph Path Validator (Step 5F Contract)
// ---------------------------------------------------------------------------

export function validateProfilePhotoPath(
  raw: unknown,
  expectedGraduateId?: string
): ValidationResult<string | null> {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      field: 'profile_photo_path',
      error: 'Profile photo path must be an internal storage object reference.',
    };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: null };

  if (trimmed.length > EXTENDED_FIELD_MAX_LENGTHS.photo_path) {
    return {
      valid: false,
      field: 'profile_photo_path',
      error: 'Profile photo storage reference exceeds maximum length.',
    };
  }

  // Reject URLs, signed URLs, data/base64 URIs, traversal, backslashes, absolute paths, and SVG
  if (
    /^(https?:|data:|blob:|file:|\/)/i.test(trimmed) ||
    trimmed.includes('://') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    /^[A-Za-z]:/.test(trimmed) ||
    /\.svg$/i.test(trimmed)
  ) {
    return {
      valid: false,
      field: 'profile_photo_path',
      error:
        'Profile photo path must be a server-controlled private storage reference (JPEG, PNG, or WebP) and never a URL, signed URL, base64 image, SVG, or local file path.',
    };
  }

  // Validate exact 3-segment structure: graduates/{graduate_id}/{server_generated_filename}.{ext}
  const segments = trimmed.split('/');
  if (
    segments.length !== PRIVATE_PHOTO_STORAGE_CONTRACT.expectedSegmentCount ||
    segments[0] !== PRIVATE_PHOTO_STORAGE_CONTRACT.rootPrefix ||
    segments[1].length === 0 ||
    !PRIVATE_PHOTO_STORAGE_CONTRACT.filenamePattern.test(segments[2])
  ) {
    return {
      valid: false,
      field: 'profile_photo_path',
      error:
        'Profile photo path must match graduates/{graduate_id}/{filename}.{jpg|jpeg|png|webp} with no nested directories.',
    };
  }

  // DB5-007: Owner-bound verification via direct equality (NEVER interpolate graduate_id into RegExp)
  if (expectedGraduateId !== undefined) {
    const cleanOwnerId = expectedGraduateId.trim();
    if (!cleanOwnerId || cleanOwnerId.includes('/') || cleanOwnerId.includes('\\') || cleanOwnerId.includes('..')) {
      return {
        valid: false,
        field: 'profile_photo_path',
        error: 'Expected graduate identifier is invalid for photo path ownership verification.',
      };
    }
    if (segments[1] !== cleanOwnerId) {
      return {
        valid: false,
        field: 'profile_photo_path',
        error: 'Profile photo path does not belong to the specified graduate profile.',
      };
    }
  }

  return { valid: true, value: trimmed };
}

// ---------------------------------------------------------------------------
// 3. Structured Array Validators (Strict Keys, No Duplicates, No Silent Truncation)
// ---------------------------------------------------------------------------

const OTHER_LINK_KEYS = new Set(['id', 'label', 'url']);

export function validateOtherLinks(raw: unknown): ValidationResult<OtherProfessionalLink[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return { valid: false, field: 'other_links', error: 'Other links must be provided as a list.' };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.other_links) {
    return {
      valid: false,
      field: 'other_links',
      error: `Other links cannot exceed ${STRUCTURED_ARRAY_LIMITS.other_links} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: OtherProfessionalLink[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `other_links[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each link entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, OTHER_LINK_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in other links entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate link entry ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const labelRes = validateStrictString(
      item.label,
      `${prefix}.label`,
      'Link label',
      EXTENDED_FIELD_MAX_LENGTHS.link_label,
      true
    );
    if (!labelRes.valid) return { valid: false, field: labelRes.field, error: labelRes.error };

    const urlRes = validateSafeWebUrl(
      item.url,
      `${prefix}.url`,
      'Link URL',
      EXTENDED_FIELD_MAX_LENGTHS.link_url,
      true
    );
    if (!urlRes.valid) return { valid: false, field: urlRes.field, error: urlRes.error };

    out.push({ id: idRes.value!, label: labelRes.value!, url: urlRes.value! });
  }
  return { valid: true, value: out };
}

const ADDITIONAL_EDUCATION_KEYS = new Set([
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
]);

export function validateAdditionalEducation(
  raw: unknown,
  options: { strictJsonNumbers?: boolean } = {}
): ValidationResult<AdditionalEducationEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      field: 'additional_education',
      error: 'Additional education must be provided as a list.',
    };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.additional_education) {
    return {
      valid: false,
      field: 'additional_education',
      error: `Additional education cannot exceed ${STRUCTURED_ARRAY_LIMITS.additional_education} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: AdditionalEducationEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `additional_education[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each education entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, ADDITIONAL_EDUCATION_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in additional education entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate education entry ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const instRes = validateStrictString(
      item.institution,
      `${prefix}.institution`,
      'Institution',
      EXTENDED_FIELD_MAX_LENGTHS.institution,
      true
    );
    if (!instRes.valid) return { valid: false, field: instRes.field, error: instRes.error };

    const qualRes = validateStrictString(
      item.qualification,
      `${prefix}.qualification`,
      'Qualification',
      EXTENDED_FIELD_MAX_LENGTHS.qualification,
      true
    );
    if (!qualRes.valid) return { valid: false, field: qualRes.field, error: qualRes.error };

    const progRes = validateStrictString(
      item.programme,
      `${prefix}.programme`,
      'Programme',
      EXTENDED_FIELD_MAX_LENGTHS.programme,
      true
    );
    if (!progRes.valid) return { valid: false, field: progRes.field, error: progRes.error };

    if (item.is_current !== undefined && typeof item.is_current !== 'boolean') {
      return {
        valid: false,
        field: `${prefix}.is_current`,
        error: 'Currently studying indicator must be true or false.',
      };
    }
    const isCurrent = Boolean(item.is_current);

    const startRes = validateYearMonth(item.start_month, `${prefix}.start_month`, 'Start month', true);
    if (!startRes.valid) return { valid: false, field: startRes.field, error: startRes.error };

    const endRes = validateYearMonth(item.end_month, `${prefix}.end_month`, 'End month', false);
    if (!endRes.valid) return { valid: false, field: endRes.field, error: endRes.error };

    // Education entries allow an expected completion month even when `is_current` is true,
    // as long as end_month >= start_month.
    if (startRes.value && endRes.value && endRes.value < startRes.value) {
      return {
        valid: false,
        field: `${prefix}.end_month`,
        error: 'Education end or expected completion date cannot be earlier than its start date.',
      };
    }

    const cgpaRes = validateCgpaPair(item.cgpa, item.cgpa_scale, prefix, {
      allowNumericStrings: !options.strictJsonNumbers,
    });
    if (!cgpaRes.valid) return { valid: false, field: cgpaRes.field, error: cgpaRes.error };

    const courseworkRes = validateStringList(
      item.relevant_coursework,
      `${prefix}.relevant_coursework`,
      'Relevant coursework',
      NESTED_LIST_LIMITS.relevant_coursework,
      EXTENDED_FIELD_MAX_LENGTHS.coursework_item
    );
    if (!courseworkRes.valid) {
      return { valid: false, field: courseworkRes.field, error: courseworkRes.error };
    }

    const honoursRes = validateStrictString(
      item.academic_honours,
      `${prefix}.academic_honours`,
      'Academic honours',
      EXTENDED_FIELD_MAX_LENGTHS.academic_honours,
      false
    );
    if (!honoursRes.valid) return { valid: false, field: honoursRes.field, error: honoursRes.error };

    out.push({
      id: idRes.value!,
      institution: instRes.value!,
      qualification: qualRes.value!,
      programme: progRes.value!,
      start_month: startRes.value!,
      end_month: endRes.value ?? null,
      is_current: isCurrent,
      cgpa: cgpaRes.value!.cgpa,
      cgpa_scale: cgpaRes.value!.cgpa_scale,
      relevant_coursework: courseworkRes.value!,
      academic_honours: honoursRes.value!,
    });
  }

  return { valid: true, value: out };
}

const WORK_EXPERIENCE_KEYS = new Set([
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
]);

export function validateWorkExperiences(raw: unknown): ValidationResult<WorkExperienceEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      field: 'work_experiences',
      error: 'Work experiences must be provided as a list.',
    };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.work_experiences) {
    return {
      valid: false,
      field: 'work_experiences',
      error: `Work experiences cannot exceed ${STRUCTURED_ARRAY_LIMITS.work_experiences} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: WorkExperienceEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `work_experiences[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each work experience entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, WORK_EXPERIENCE_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in work experience entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate work experience ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const orgRes = validateStrictString(
      item.organisation,
      `${prefix}.organisation`,
      'Organisation',
      EXTENDED_FIELD_MAX_LENGTHS.organisation,
      true
    );
    if (!orgRes.valid) return { valid: false, field: orgRes.field, error: orgRes.error };

    const posRes = validateStrictString(
      item.position,
      `${prefix}.position`,
      'Position',
      EXTENDED_FIELD_MAX_LENGTHS.position,
      true
    );
    if (!posRes.valid) return { valid: false, field: posRes.field, error: posRes.error };

    if (typeof item.experience_type !== 'string' || !WORK_EXPERIENCE_TYPE_SET.has(item.experience_type.trim())) {
      return {
        valid: false,
        field: `${prefix}.experience_type`,
        error: 'Please select a valid experience type.',
      };
    }
    const expType = item.experience_type.trim() as WorkExperienceType;

    const locRes = validateStrictString(
      item.location,
      `${prefix}.location`,
      'Location',
      EXTENDED_FIELD_MAX_LENGTHS.location,
      false
    );
    if (!locRes.valid) return { valid: false, field: locRes.field, error: locRes.error };

    if (item.is_current !== undefined && typeof item.is_current !== 'boolean') {
      return {
        valid: false,
        field: `${prefix}.is_current`,
        error: 'Currently working or interning indicator must be true or false.',
      };
    }
    const isCurrent = Boolean(item.is_current);

    const startRes = validateYearMonth(item.start_month, `${prefix}.start_month`, 'Start month', true);
    if (!startRes.valid) return { valid: false, field: startRes.field, error: startRes.error };

    const endRes = validateYearMonth(
      item.end_month,
      `${prefix}.end_month`,
      'End month',
      !isCurrent
    );
    if (!endRes.valid) return { valid: false, field: endRes.field, error: endRes.error };

    const orderRes = validateChronologicalOrder(
      startRes.value!,
      endRes.value ?? null,
      isCurrent,
      `${prefix}.end_month`,
      'Experience'
    );
    if (!orderRes.valid) return { valid: false, field: orderRes.field, error: orderRes.error };

    const descRes = validateStrictString(
      item.description,
      `${prefix}.description`,
      'Description',
      EXTENDED_FIELD_MAX_LENGTHS.description,
      false
    );
    if (!descRes.valid) return { valid: false, field: descRes.field, error: descRes.error };

    const highlightsRes = validateStringList(
      item.highlights,
      `${prefix}.highlights`,
      'Achievement highlights',
      NESTED_LIST_LIMITS.highlights,
      EXTENDED_FIELD_MAX_LENGTHS.highlight_item
    );
    if (!highlightsRes.valid) {
      return { valid: false, field: highlightsRes.field, error: highlightsRes.error };
    }

    out.push({
      id: idRes.value!,
      organisation: orgRes.value!,
      position: posRes.value!,
      experience_type: expType,
      location: locRes.value!,
      start_month: startRes.value!,
      end_month: endRes.value ?? null,
      is_current: isCurrent,
      description: descRes.value!,
      highlights: highlightsRes.value!,
    });
  }

  return { valid: true, value: out };
}

const PROJECT_KEYS = new Set([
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
]);

export function validateProjects(raw: unknown): ValidationResult<ProjectEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return { valid: false, field: 'projects', error: 'Projects must be provided as a list.' };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.projects) {
    return {
      valid: false,
      field: 'projects',
      error: `Projects cannot exceed ${STRUCTURED_ARRAY_LIMITS.projects} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: ProjectEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `projects[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each project entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, PROJECT_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in project entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate project entry ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const titleRes = validateStrictString(
      item.title,
      `${prefix}.title`,
      'Project title',
      EXTENDED_FIELD_MAX_LENGTHS.project_title,
      true
    );
    if (!titleRes.valid) return { valid: false, field: titleRes.field, error: titleRes.error };

    const roleRes = validateStrictString(
      item.role,
      `${prefix}.role`,
      'Project role',
      EXTENDED_FIELD_MAX_LENGTHS.project_role,
      false
    );
    if (!roleRes.valid) return { valid: false, field: roleRes.field, error: roleRes.error };

    if (typeof item.category !== 'string' || !PROJECT_CATEGORY_SET.has(item.category.trim())) {
      return {
        valid: false,
        field: `${prefix}.category`,
        error: 'Please select a valid project category.',
      };
    }
    const category = item.category.trim() as ProjectCategory;

    if (item.is_ongoing !== undefined && typeof item.is_ongoing !== 'boolean') {
      return {
        valid: false,
        field: `${prefix}.is_ongoing`,
        error: 'Ongoing indicator must be true or false.',
      };
    }
    const isOngoing = Boolean(item.is_ongoing);

    const startRes = validateYearMonth(item.start_month, `${prefix}.start_month`, 'Project start month', false);
    if (!startRes.valid) return { valid: false, field: startRes.field, error: startRes.error };

    const endRes = validateYearMonth(item.end_month, `${prefix}.end_month`, 'Project end month', false);
    if (!endRes.valid) return { valid: false, field: endRes.field, error: endRes.error };

    const orderRes = validateChronologicalOrder(
      startRes.value ?? null,
      endRes.value ?? null,
      isOngoing,
      `${prefix}.end_month`,
      'Project'
    );
    if (!orderRes.valid) return { valid: false, field: orderRes.field, error: orderRes.error };

    const descRes = validateStrictString(
      item.description,
      `${prefix}.description`,
      'Project description',
      EXTENDED_FIELD_MAX_LENGTHS.description,
      false
    );
    if (!descRes.valid) return { valid: false, field: descRes.field, error: descRes.error };

    const techRes = validateStringList(
      item.technologies,
      `${prefix}.technologies`,
      'Technologies and tools',
      NESTED_LIST_LIMITS.technologies,
      EXTENDED_FIELD_MAX_LENGTHS.technology_item
    );
    if (!techRes.valid) return { valid: false, field: techRes.field, error: techRes.error };

    const urlRes = validateSafeWebUrl(
      item.url,
      `${prefix}.url`,
      'Project URL',
      EXTENDED_FIELD_MAX_LENGTHS.link_url,
      false
    );
    if (!urlRes.valid) return { valid: false, field: urlRes.field, error: urlRes.error };

    const highlightsRes = validateStringList(
      item.highlights,
      `${prefix}.highlights`,
      'Achievement highlights',
      NESTED_LIST_LIMITS.highlights,
      EXTENDED_FIELD_MAX_LENGTHS.highlight_item
    );
    if (!highlightsRes.valid) {
      return { valid: false, field: highlightsRes.field, error: highlightsRes.error };
    }

    out.push({
      id: idRes.value!,
      title: titleRes.value!,
      role: roleRes.value!,
      category,
      start_month: startRes.value ?? null,
      end_month: endRes.value ?? null,
      is_ongoing: isOngoing,
      description: descRes.value!,
      technologies: techRes.value!,
      url: urlRes.value!,
      highlights: highlightsRes.value!,
    });
  }

  return { valid: true, value: out };
}

const ACTIVITY_AWARD_KEYS = new Set([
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
]);

export function validateActivitiesAwards(raw: unknown): ValidationResult<ActivityAwardEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      field: 'activities_awards',
      error: 'Activities and awards must be provided as a list.',
    };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.activities_awards) {
    return {
      valid: false,
      field: 'activities_awards',
      error: `Activities and awards cannot exceed ${STRUCTURED_ARRAY_LIMITS.activities_awards} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: ActivityAwardEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `activities_awards[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each activity or award entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, ACTIVITY_AWARD_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in activity or award entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate activity/award ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const titleRes = validateStrictString(
      item.title,
      `${prefix}.title`,
      'Activity or award title',
      EXTENDED_FIELD_MAX_LENGTHS.activity_title,
      true
    );
    if (!titleRes.valid) return { valid: false, field: titleRes.field, error: titleRes.error };

    if (typeof item.category !== 'string' || !ACTIVITY_CATEGORY_SET.has(item.category.trim())) {
      return {
        valid: false,
        field: `${prefix}.category`,
        error: 'Please select a valid activity or award category.',
      };
    }
    const category = item.category.trim() as ActivityAwardCategory;

    const orgRes = validateStrictString(
      item.organisation,
      `${prefix}.organisation`,
      'Organisation',
      EXTENDED_FIELD_MAX_LENGTHS.organisation,
      false
    );
    if (!orgRes.valid) return { valid: false, field: orgRes.field, error: orgRes.error };

    const roleRes = validateStrictString(
      item.role,
      `${prefix}.role`,
      'Position or role',
      EXTENDED_FIELD_MAX_LENGTHS.activity_role,
      false
    );
    if (!roleRes.valid) return { valid: false, field: roleRes.field, error: roleRes.error };

    if (item.is_ongoing !== undefined && typeof item.is_ongoing !== 'boolean') {
      return {
        valid: false,
        field: `${prefix}.is_ongoing`,
        error: 'Ongoing indicator must be true or false.',
      };
    }
    const isOngoing = Boolean(item.is_ongoing);

    const startRes = validateYearMonth(item.start_month, `${prefix}.start_month`, 'Start month', false);
    if (!startRes.valid) return { valid: false, field: startRes.field, error: startRes.error };

    const endRes = validateYearMonth(item.end_month, `${prefix}.end_month`, 'End month', false);
    if (!endRes.valid) return { valid: false, field: endRes.field, error: endRes.error };

    const orderRes = validateChronologicalOrder(
      startRes.value ?? null,
      endRes.value ?? null,
      isOngoing,
      `${prefix}.end_month`,
      'Activity or award'
    );
    if (!orderRes.valid) return { valid: false, field: orderRes.field, error: orderRes.error };

    const descRes = validateStrictString(
      item.description,
      `${prefix}.description`,
      'Description',
      EXTENDED_FIELD_MAX_LENGTHS.description,
      false
    );
    if (!descRes.valid) return { valid: false, field: descRes.field, error: descRes.error };

    const achRes = validateStrictString(
      item.achievement,
      `${prefix}.achievement`,
      'Achievement',
      EXTENDED_FIELD_MAX_LENGTHS.activity_achievement,
      false
    );
    if (!achRes.valid) return { valid: false, field: achRes.field, error: achRes.error };

    out.push({
      id: idRes.value!,
      title: titleRes.value!,
      category,
      organisation: orgRes.value!,
      role: roleRes.value!,
      start_month: startRes.value ?? null,
      end_month: endRes.value ?? null,
      is_ongoing: isOngoing,
      description: descRes.value!,
      achievement: achRes.value!,
    });
  }

  return { valid: true, value: out };
}

const DETAILED_CERTIFICATION_KEYS = new Set([
  'id',
  'name',
  'issuer',
  'issue_month',
  'expiry_month',
  'credential_id',
  'credential_url',
]);

export function validateDetailedCertifications(
  raw: unknown
): ValidationResult<DetailedCertificationEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      field: 'detailed_certifications',
      error: 'Detailed certifications must be provided as a list.',
    };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.detailed_certifications) {
    return {
      valid: false,
      field: 'detailed_certifications',
      error: `Detailed certifications cannot exceed ${STRUCTURED_ARRAY_LIMITS.detailed_certifications} entries.`,
    };
  }

  const seenIds = new Set<string>();
  const out: DetailedCertificationEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `detailed_certifications[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each certification entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, DETAILED_CERTIFICATION_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in detailed certification entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate certification ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const nameRes = validateStrictString(
      item.name,
      `${prefix}.name`,
      'Certification name',
      EXTENDED_FIELD_MAX_LENGTHS.cert_name,
      true
    );
    if (!nameRes.valid) return { valid: false, field: nameRes.field, error: nameRes.error };

    const issuerRes = validateStrictString(
      item.issuer,
      `${prefix}.issuer`,
      'Issuing organisation',
      EXTENDED_FIELD_MAX_LENGTHS.cert_issuer,
      true
    );
    if (!issuerRes.valid) return { valid: false, field: issuerRes.field, error: issuerRes.error };

    const issueRes = validateYearMonth(item.issue_month, `${prefix}.issue_month`, 'Issue month', true);
    if (!issueRes.valid) return { valid: false, field: issueRes.field, error: issueRes.error };

    const expiryRes = validateYearMonth(item.expiry_month, `${prefix}.expiry_month`, 'Expiry month', false);
    if (!expiryRes.valid) return { valid: false, field: expiryRes.field, error: expiryRes.error };

    if (issueRes.value && expiryRes.value && expiryRes.value < issueRes.value) {
      return {
        valid: false,
        field: `${prefix}.expiry_month`,
        error: 'Certification expiry date cannot be earlier than its issue date.',
      };
    }

    const credIdRes = validateStrictString(
      item.credential_id,
      `${prefix}.credential_id`,
      'Credential ID',
      EXTENDED_FIELD_MAX_LENGTHS.cert_credential_id,
      false
    );
    if (!credIdRes.valid) return { valid: false, field: credIdRes.field, error: credIdRes.error };

    const credUrlRes = validateSafeWebUrl(
      item.credential_url,
      `${prefix}.credential_url`,
      'Credential URL',
      EXTENDED_FIELD_MAX_LENGTHS.link_url,
      false
    );
    if (!credUrlRes.valid) return { valid: false, field: credUrlRes.field, error: credUrlRes.error };

    out.push({
      id: idRes.value!,
      name: nameRes.value!,
      issuer: issuerRes.value!,
      issue_month: issueRes.value!,
      expiry_month: expiryRes.value ?? null,
      credential_id: credIdRes.value!,
      credential_url: credUrlRes.value!,
    });
  }

  return { valid: true, value: out };
}

const PROFESSIONAL_REFERENCE_KEYS = new Set([
  'id',
  'name',
  'position',
  'organisation',
  'relationship',
  'email',
  'phone',
  'consent_attested',
  'consent_attested_at',
]);

export function validateProfessionalReferences(
  raw: unknown
): ValidationResult<ProfessionalReferenceEntry[]> {
  if (raw === undefined || raw === null) return { valid: true, value: [] };
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      field: 'professional_references',
      error: 'Professional references must be provided as a list.',
    };
  }
  if (raw.length > STRUCTURED_ARRAY_LIMITS.professional_references) {
    return {
      valid: false,
      field: 'professional_references',
      error: `Professional references cannot exceed ${STRUCTURED_ARRAY_LIMITS.professional_references} entries.`,
    };
  }

  const pdpaCheck = containsSensitiveIdData(raw);
  if (pdpaCheck.blocked) {
    return {
      valid: false,
      field: 'professional_references',
      error: pdpaCheck.reason,
    };
  }

  const seenIds = new Set<string>();
  const out: ProfessionalReferenceEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const prefix = `professional_references[${i}]`;
    if (!isPlainObject(item)) {
      return { valid: false, field: prefix, error: 'Each professional reference entry must be an object.' };
    }
    const unexpected = findUnexpectedKeys(item, PROFESSIONAL_REFERENCE_KEYS);
    if (unexpected.length > 0) {
      return {
        valid: false,
        field: `${prefix}.${unexpected[0]}`,
        error: `Unexpected field "${unexpected[0]}" in professional reference entry.`,
      };
    }

    const idRes = validateEntryId(item.id, `${prefix}.id`);
    if (!idRes.valid) return { valid: false, field: idRes.field, error: idRes.error };
    if (seenIds.has(idRes.value!)) {
      return { valid: false, field: `${prefix}.id`, error: `Duplicate reference ID "${idRes.value}".` };
    }
    seenIds.add(idRes.value!);

    const nameRes = validateStrictString(
      item.name,
      `${prefix}.name`,
      'Referee name',
      EXTENDED_FIELD_MAX_LENGTHS.ref_name,
      true
    );
    if (!nameRes.valid) return { valid: false, field: nameRes.field, error: nameRes.error };

    const posRes = validateStrictString(
      item.position,
      `${prefix}.position`,
      'Referee position',
      EXTENDED_FIELD_MAX_LENGTHS.ref_position,
      true
    );
    if (!posRes.valid) return { valid: false, field: posRes.field, error: posRes.error };

    const orgRes = validateStrictString(
      item.organisation,
      `${prefix}.organisation`,
      'Referee organisation',
      EXTENDED_FIELD_MAX_LENGTHS.ref_organisation,
      true
    );
    if (!orgRes.valid) return { valid: false, field: orgRes.field, error: orgRes.error };

    const relRes = validateStrictString(
      item.relationship,
      `${prefix}.relationship`,
      'Relationship to applicant',
      EXTENDED_FIELD_MAX_LENGTHS.ref_relationship,
      true
    );
    if (!relRes.valid) return { valid: false, field: relRes.field, error: relRes.error };

    const emailRes = validateStrictString(
      item.email,
      `${prefix}.email`,
      'Referee email',
      EXTENDED_FIELD_MAX_LENGTHS.ref_email,
      false
    );
    if (!emailRes.valid) return { valid: false, field: emailRes.field, error: emailRes.error };
    if (emailRes.value && !SIMPLE_EMAIL_RE.test(emailRes.value)) {
      return {
        valid: false,
        field: `${prefix}.email`,
        error: 'Please enter a valid referee email address or leave it blank.',
      };
    }

    const phoneRes = validateStrictString(
      item.phone,
      `${prefix}.phone`,
      'Referee phone number',
      EXTENDED_FIELD_MAX_LENGTHS.ref_phone,
      false
    );
    if (!phoneRes.valid) return { valid: false, field: phoneRes.field, error: phoneRes.error };

    if (item.consent_attested !== true) {
      return {
        valid: false,
        field: `${prefix}.consent_attested`,
        error:
          'You must confirm that this referee has given permission before storing their details.',
      };
    }

    let attestedAt: string | null = null;
    if (item.consent_attested_at !== undefined && item.consent_attested_at !== null && item.consent_attested_at !== '') {
      if (typeof item.consent_attested_at !== 'string' || !ISO_TIMESTAMP_RE.test(item.consent_attested_at.trim())) {
        return {
          valid: false,
          field: `${prefix}.consent_attested_at`,
          error: 'Consent attestation timestamp must be a valid ISO-8601 timestamp.',
        };
      }
      attestedAt = item.consent_attested_at.trim();
    }

    out.push({
      id: idRes.value!,
      name: nameRes.value!,
      position: posRes.value!,
      organisation: orgRes.value!,
      relationship: relRes.value!,
      email: emailRes.value!.toLowerCase(),
      phone: phoneRes.value!,
      consent_attested: true,
      consent_attested_at: attestedAt,
    });
  }

  return { valid: true, value: out };
}

// ---------------------------------------------------------------------------
// 4. Versioned Resume Preferences Defaults, Validation & Normalisation
// ---------------------------------------------------------------------------

export function getDefaultResumePreferences(
  templateId: ResumeTemplateId = 'ats_friendly',
  language: ResumeLanguage = 'en'
): ResumePreferences {
  return createCanonicalDefaultPreferences(templateId, language);
}

const RESUME_PREFERENCES_KEYS = new Set([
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

const REQUIRED_WRITE_PREFERENCE_KEYS = [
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
] as const;

export interface ValidateResumePreferencesOptions {
  /**
   * When true (used for owner PATCH /api/graduates/:id/resume-preferences writes),
   * requires a complete canonical v1 preference object, rejects null/empty payloads,
   * rejects show_photo: true, and enforces ATS-Friendly restrictions strictly.
   */
  strictWrite?: boolean;
  /**
   * Internal read-only inspection flag used when parsing stored future-version records
   * without throwing; never enabled for writes.
   */
  allowFutureVersionRead?: boolean;
}

export function validateResumePreferences(
  raw: unknown,
  options: ValidateResumePreferencesOptions = {}
): ValidationResult<ResumePreferences> {
  const strictWrite = Boolean(options.strictWrite);
  const allowFutureVersionRead = !strictWrite && Boolean(options.allowFutureVersionRead);

  if (raw === undefined || raw === null) {
    if (strictWrite) {
      return {
        valid: false,
        field: 'resume_preferences',
        error: 'A complete resume preferences configuration is required when saving.',
      };
    }
    return { valid: true, value: getDefaultResumePreferences() };
  }
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      field: 'resume_preferences',
      error: 'Resume preferences must be a valid JSON object.',
    };
  }
  if (Object.keys(raw).length === 0) {
    if (strictWrite) {
      return {
        valid: false,
        field: 'resume_preferences',
        error: 'A complete resume preferences configuration is required when saving.',
      };
    }
    return { valid: true, value: getDefaultResumePreferences() };
  }

  const unexpected = findUnexpectedKeys(raw, RESUME_PREFERENCES_KEYS);
  if (unexpected.length > 0) {
    return {
      valid: false,
      field: `resume_preferences.${unexpected[0]}`,
      error: 'One or more unsupported fields are not permitted in resume preferences.',
    };
  }

  if (strictWrite) {
    for (const reqKey of REQUIRED_WRITE_PREFERENCE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(raw, reqKey) || raw[reqKey] === undefined) {
        return {
          valid: false,
          field: `resume_preferences.${reqKey}`,
          error: 'Resume preferences payload is incomplete. Please reload and try saving again.',
        };
      }
    }
  }

  let schemaVersion = CURRENT_RESUME_PREFERENCES_VERSION;
  if (raw.schema_version !== undefined) {
    if (
      typeof raw.schema_version !== 'number' ||
      !Number.isInteger(raw.schema_version) ||
      raw.schema_version < 1
    ) {
      return {
        valid: false,
        field: 'resume_preferences.schema_version',
        error: 'Resume preferences schema version must be a supported positive integer.',
      };
    }
    if (!allowFutureVersionRead && raw.schema_version !== CURRENT_RESUME_PREFERENCES_VERSION) {
      return {
        valid: false,
        field: 'resume_preferences.schema_version',
        error: 'Unsupported resume preferences schema version.',
      };
    }
    schemaVersion = raw.schema_version;
  }

  let templateId: ResumeTemplateId = 'ats_friendly';
  if (raw.template_id !== undefined) {
    if (typeof raw.template_id !== 'string' || !RESUME_TEMPLATE_SET.has(raw.template_id)) {
      return {
        valid: false,
        field: 'resume_preferences.template_id',
        error: 'Please choose a supported resume template.',
      };
    }
    templateId = raw.template_id as ResumeTemplateId;
  }

  let language: ResumeLanguage = 'en';
  if (raw.language !== undefined) {
    if (typeof raw.language !== 'string' || !RESUME_LANGUAGE_SET.has(raw.language)) {
      return {
        valid: false,
        field: 'resume_preferences.language',
        error: 'Resume language must be en or bm.',
      };
    }
    language = raw.language as ResumeLanguage;
  }

  const defaults = getDefaultResumePreferences(templateId, language);

  let colorTheme: ResumeColorTheme = defaults.color_theme;
  if (raw.color_theme !== undefined) {
    if (typeof raw.color_theme !== 'string' || !RESUME_COLOR_SET.has(raw.color_theme)) {
      return {
        valid: false,
        field: 'resume_preferences.color_theme',
        error: 'Please choose a supported resume colour theme.',
      };
    }
    colorTheme = raw.color_theme as ResumeColorTheme;
  }

  let fontPreset: ResumeFontPreset = defaults.font_preset;
  if (raw.font_preset !== undefined) {
    if (typeof raw.font_preset !== 'string' || !RESUME_FONT_SET.has(raw.font_preset)) {
      return {
        valid: false,
        field: 'resume_preferences.font_preset',
        error: 'Please choose a supported resume font preset.',
      };
    }
    fontPreset = raw.font_preset as ResumeFontPreset;
  }

  let pageSize: ResumePageSize = defaults.page_size;
  if (raw.page_size !== undefined) {
    if (typeof raw.page_size !== 'string' || !RESUME_PAGE_SIZE_SET.has(raw.page_size)) {
      return {
        valid: false,
        field: 'resume_preferences.page_size',
        error: 'Page size must be either A4 or Letter.',
      };
    }
    pageSize = raw.page_size as ResumePageSize;
  }

  let layout: ResumeLayout = defaults.layout;
  if (raw.layout !== undefined) {
    if (typeof raw.layout !== 'string' || !RESUME_LAYOUT_SET.has(raw.layout)) {
      return {
        valid: false,
        field: 'resume_preferences.layout',
        error: 'Layout must be either single_column or two_column.',
      };
    }
    layout = raw.layout as ResumeLayout;
  }

  let referenceDisplayMode: ResumeReferenceDisplayMode = defaults.reference_display_mode;
  if (raw.reference_display_mode !== undefined) {
    if (
      typeof raw.reference_display_mode !== 'string' ||
      !RESUME_REF_MODE_SET.has(raw.reference_display_mode)
    ) {
      return {
        valid: false,
        field: 'resume_preferences.reference_display_mode',
        error: 'Reference display mode must be upon_request, hidden, or show_details.',
      };
    }
    referenceDisplayMode = raw.reference_display_mode as ResumeReferenceDisplayMode;
  }

  let spacing: ResumeSpacingPreset = defaults.spacing;
  if (raw.spacing !== undefined) {
    if (typeof raw.spacing !== 'string' || !RESUME_SPACING_SET.has(raw.spacing)) {
      return {
        valid: false,
        field: 'resume_preferences.spacing',
        error: 'Spacing preference must be compact, standard, or relaxed.',
      };
    }
    spacing = raw.spacing as ResumeSpacingPreset;
  }

  let showPhoto = defaults.show_photo;
  if (raw.show_photo !== undefined) {
    if (typeof raw.show_photo !== 'boolean') {
      return {
        valid: false,
        field: 'resume_preferences.show_photo',
        error: 'Show profile photograph setting must be true or false.',
      };
    }
    if (strictWrite && raw.show_photo === true) {
      return {
        valid: false,
        field: 'resume_preferences.show_photo',
        error: 'Profile photograph display is not enabled in this release.',
      };
    }
    showPhoto = raw.show_photo;
  }

  let showSaharaBranding = defaults.show_sahara_branding;
  if (raw.show_sahara_branding !== undefined) {
    if (typeof raw.show_sahara_branding !== 'boolean') {
      return {
        valid: false,
        field: 'resume_preferences.show_sahara_branding',
        error: 'Show SaHARA branding setting must be true or false.',
      };
    }
    showSaharaBranding = raw.show_sahara_branding;
  }

  // Enforce ATS-Friendly safeguards on write so direct API calls cannot bypass UI restrictions
  if (strictWrite && templateId === 'ats_friendly') {
    if (layout !== 'single_column') {
      return {
        valid: false,
        field: 'resume_preferences.layout',
        error: 'ATS-Friendly requires a single-column layout.',
      };
    }
    if (colorTheme !== 'charcoal_mono') {
      return {
        valid: false,
        field: 'resume_preferences.color_theme',
        error: 'ATS-Friendly requires the neutral Charcoal Mono colour theme.',
      };
    }
    if (showSaharaBranding) {
      return {
        valid: false,
        field: 'resume_preferences.show_sahara_branding',
        error: 'ATS-Friendly excludes platform branding.',
      };
    }
  }

  let sectionOrder: ResumeSectionId[] = [...defaults.section_order];
  if (raw.section_order !== undefined) {
    if (!Array.isArray(raw.section_order)) {
      return {
        valid: false,
        field: 'resume_preferences.section_order',
        error: 'Section ordering must be a list of section identifiers.',
      };
    }
    const seen = new Set<string>();
    const validatedOrder: ResumeSectionId[] = [];
    for (const sec of raw.section_order) {
      if (typeof sec !== 'string' || !RESUME_SECTION_SET.has(sec)) {
        return {
          valid: false,
          field: 'resume_preferences.section_order',
          error: 'Section ordering contains an unsupported section identifier.',
        };
      }
      if (seen.has(sec)) {
        return {
          valid: false,
          field: 'resume_preferences.section_order',
          error: 'Each resume section may appear only once in section ordering.',
        };
      }
      seen.add(sec);
      validatedOrder.push(sec as ResumeSectionId);
    }
    if (strictWrite && validatedOrder.length !== RESUME_SECTION_IDS.length) {
      return {
        valid: false,
        field: 'resume_preferences.section_order',
        error: 'Section ordering must include all supported resume sections exactly once.',
      };
    }
    for (const missingSec of defaults.section_order) {
      if (!seen.has(missingSec)) {
        validatedOrder.push(missingSec);
      }
    }
    sectionOrder = validatedOrder;
  }

  const sectionVisibility: Record<ResumeSectionId, boolean> = { ...defaults.section_visibility };
  if (raw.section_visibility !== undefined) {
    if (!isPlainObject(raw.section_visibility)) {
      return {
        valid: false,
        field: 'resume_preferences.section_visibility',
        error: 'Section visibility must be a map of section identifiers to booleans.',
      };
    }
    for (const [key, val] of Object.entries(raw.section_visibility)) {
      if (!RESUME_SECTION_SET.has(key)) {
        return {
          valid: false,
          field: 'resume_preferences.section_visibility',
          error: 'Section visibility contains an unsupported section identifier.',
        };
      }
      if (typeof val !== 'boolean') {
        return {
          valid: false,
          field: `resume_preferences.section_visibility.${key}`,
          error: 'Section visibility values must be true or false.',
        };
      }
      sectionVisibility[key as ResumeSectionId] = val;
    }
    if (strictWrite) {
      for (const sec of RESUME_SECTION_IDS) {
        if (!Object.prototype.hasOwnProperty.call(raw.section_visibility, sec)) {
          return {
            valid: false,
            field: `resume_preferences.section_visibility.${sec}`,
            error: 'Section visibility must include every supported resume section.',
          };
        }
      }
    }
  }

  return {
    valid: true,
    value: {
      schema_version: schemaVersion,
      template_id: templateId,
      color_theme: colorTheme,
      font_preset: fontPreset,
      page_size: pageSize,
      layout,
      section_order: sectionOrder,
      section_visibility: sectionVisibility,
      language,
      show_photo: showPhoto,
      show_sahara_branding: showSaharaBranding,
      reference_display_mode: referenceDisplayMode,
      spacing,
    },
  };
}

/**
 * Strict write-boundary validator for `PATCH /api/graduates/:id/resume-preferences`.
 */
export function validateResumePreferencesForWrite(
  raw: unknown
): ValidationResult<ResumePreferences> {
  return validateResumePreferences(raw, { strictWrite: true });
}

export type StoredResumePreferencesStatus =
  | 'default'
  | 'saved'
  | 'future_version'
  | 'recovered';

export interface InspectedStoredResumePreferences {
  preferences: ResumePreferences;
  status: StoredResumePreferencesStatus;
  storedSchemaVersion: number | null;
}

/**
 * Inspects stored `resume_preferences` JSON safely for read paths:
 * - Missing / null / empty `{}` -> `default` (using fallbackLanguage, never writes to DB).
 * - Stored `schema_version > CURRENT_RESUME_PREFERENCES_VERSION` -> `future_version` with
 *   safe read-only normalised fallback so future-version rows are never silently downgraded.
 * - Valid v1 object -> `saved` (with `show_photo` rendered safely as false in Step 5E without
 *   mutating the stored row).
 * - Partially corrupted v1 object -> `recovered` (recovers valid recognised fields cleanly).
 */
export function inspectStoredResumePreferences(
  raw: unknown,
  fallbackLanguage: ResumeLanguage = 'en'
): InspectedStoredResumePreferences {
  const safeFallbackLang: ResumeLanguage = fallbackLanguage === 'bm' ? 'bm' : 'en';

  if (raw === undefined || raw === null) {
    return {
      preferences: getDefaultResumePreferences('ats_friendly', safeFallbackLang),
      status: 'default',
      storedSchemaVersion: null,
    };
  }

  if (!isPlainObject(raw)) {
    return {
      preferences: getDefaultResumePreferences('ats_friendly', safeFallbackLang),
      status: 'recovered',
      storedSchemaVersion: null,
    };
  }

  if (Object.keys(raw).length === 0) {
    return {
      preferences: getDefaultResumePreferences('ats_friendly', safeFallbackLang),
      status: 'default',
      storedSchemaVersion: null,
    };
  }

  const rawSchemaVersion =
    typeof raw.schema_version === 'number' &&
    Number.isInteger(raw.schema_version) &&
    raw.schema_version >= 1
      ? raw.schema_version
      : null;

  if (rawSchemaVersion !== null && rawSchemaVersion > CURRENT_RESUME_PREFERENCES_VERSION) {
    const fallbackNormalized = normalizeResumePreferences(raw, safeFallbackLang);
    const { effective } = resolveEffectiveResumePreferences({
      ...fallbackNormalized,
      show_photo: false,
    });
    return {
      preferences: {
        ...effective,
        schema_version: rawSchemaVersion,
      },
      status: 'future_version',
      storedSchemaVersion: rawSchemaVersion,
    };
  }

  const strictCheck = validateResumePreferences(raw, { strictWrite: false });
  if (strictCheck.valid && strictCheck.value) {
    const { effective } = resolveEffectiveResumePreferences(strictCheck.value);
    return {
      preferences: effective,
      status: 'saved',
      storedSchemaVersion: strictCheck.value.schema_version,
    };
  }

  const recovered = normalizeResumePreferences(raw, safeFallbackLang);
  const { effective } = resolveEffectiveResumePreferences(recovered);
  return {
    preferences: {
      ...effective,
      schema_version: CURRENT_RESUME_PREFERENCES_VERSION,
    },
    status: 'recovered',
    storedSchemaVersion: rawSchemaVersion,
  };
}

/**
 * Safely normalises stored/missing/future-version resume preferences for read paths
 * without throwing or losing valid recognised fields.
 */
export function normalizeResumePreferences(
  raw: unknown,
  fallbackLanguage: ResumeLanguage = 'en'
): ResumePreferences {
  const safeFallbackLang: ResumeLanguage = fallbackLanguage === 'bm' ? 'bm' : 'en';
  if (!isPlainObject(raw) || Object.keys(raw).length === 0) {
    return getDefaultResumePreferences('ats_friendly', safeFallbackLang);
  }
  const templateId: ResumeTemplateId =
    typeof raw.template_id === 'string' && RESUME_TEMPLATE_SET.has(raw.template_id)
      ? (raw.template_id as ResumeTemplateId)
      : 'ats_friendly';
  const language: ResumeLanguage =
    typeof raw.language === 'string' && RESUME_LANGUAGE_SET.has(raw.language)
      ? (raw.language as ResumeLanguage)
      : safeFallbackLang;

  const defaults = getDefaultResumePreferences(templateId, language);

  // Extract only recognised keys so future schema versions with new keys degrade gracefully
  const safeSubset: Record<string, unknown> = {};
  for (const key of RESUME_PREFERENCES_KEYS) {
    if (raw[key] !== undefined) {
      safeSubset[key] = raw[key];
    }
  }
  const validated = validateResumePreferences(safeSubset, {
    strictWrite: false,
    allowFutureVersionRead: true,
  });
  if (validated.valid && validated.value) {
    return { ...validated.value, show_photo: false };
  }

  // Fallback field-by-field recovery for partially corrupted legacy JSON
  const recoveredOrder = Array.isArray(raw.section_order)
    ? normalizeCanonicalSectionOrder(
        raw.section_order.filter(
          (item): item is ResumeSectionId =>
            typeof item === 'string' && RESUME_SECTION_SET.has(item)
        ),
        defaults.section_order
      )
    : [...defaults.section_order];

  const recoveredVisibility: Record<ResumeSectionId, boolean> = {
    ...defaults.section_visibility,
  };
  if (isPlainObject(raw.section_visibility)) {
    for (const sec of RESUME_SECTION_IDS) {
      if (typeof raw.section_visibility[sec] === 'boolean') {
        recoveredVisibility[sec] = raw.section_visibility[sec] as boolean;
      }
    }
  }

  return {
    schema_version:
      typeof raw.schema_version === 'number' &&
      Number.isInteger(raw.schema_version) &&
      raw.schema_version >= 1
        ? raw.schema_version
        : defaults.schema_version,
    template_id: templateId,
    color_theme:
      typeof raw.color_theme === 'string' && RESUME_COLOR_SET.has(raw.color_theme)
        ? (raw.color_theme as ResumeColorTheme)
        : defaults.color_theme,
    font_preset:
      typeof raw.font_preset === 'string' && RESUME_FONT_SET.has(raw.font_preset)
        ? (raw.font_preset as ResumeFontPreset)
        : defaults.font_preset,
    page_size:
      typeof raw.page_size === 'string' && RESUME_PAGE_SIZE_SET.has(raw.page_size)
        ? (raw.page_size as ResumePageSize)
        : defaults.page_size,
    layout:
      typeof raw.layout === 'string' && RESUME_LAYOUT_SET.has(raw.layout)
        ? (raw.layout as ResumeLayout)
        : defaults.layout,
    section_order: recoveredOrder,
    section_visibility: recoveredVisibility,
    language,
    show_photo: false,
    show_sahara_branding:
      typeof raw.show_sahara_branding === 'boolean'
        ? raw.show_sahara_branding
        : defaults.show_sahara_branding,
    reference_display_mode:
      typeof raw.reference_display_mode === 'string' &&
      RESUME_REF_MODE_SET.has(raw.reference_display_mode)
        ? (raw.reference_display_mode as ResumeReferenceDisplayMode)
        : defaults.reference_display_mode,
    spacing:
      typeof raw.spacing === 'string' && RESUME_SPACING_SET.has(raw.spacing)
        ? (raw.spacing as ResumeSpacingPreset)
        : defaults.spacing,
  };
}

// ---------------------------------------------------------------------------
// 5. Composite Extended Profile & Private Profile Payload Validators
// ---------------------------------------------------------------------------

const EXTENDED_PROFILE_TOP_KEYS = new Set([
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

export function validateExtendedProfileFieldsPayload(
  payload: unknown,
  options: { strictJsonNumbers?: boolean } = {}
): ValidationResult<ExtendedGraduateProfileFields> {
  if (!isPlainObject(payload)) {
    return { valid: false, error: 'Extended profile payload must be a JSON object.' };
  }

  const byteSize = measureJsonByteLength(payload);
  if (byteSize > MAX_EXTENDED_PROFILE_PAYLOAD_BYTES) {
    return {
      valid: false,
      error: `Extended profile data exceeds the maximum allowed payload size (${Math.round(
        MAX_EXTENDED_PROFILE_PAYLOAD_BYTES / 1024
      )} KB).`,
    };
  }

  const unexpected = findUnexpectedKeys(payload, EXTENDED_PROFILE_TOP_KEYS);
  if (unexpected.length > 0) {
    return {
      valid: false,
      field: unexpected[0],
      error: `Unexpected extended profile field "${unexpected[0]}".`,
    };
  }

  const pdpaCheck = containsSensitiveIdData(payload);
  if (pdpaCheck.blocked) {
    return { valid: false, error: pdpaCheck.reason };
  }

  const out: ExtendedGraduateProfileFields = {};

  if (payload.academic_stage !== undefined) {
    const res = validateAcademicStage(payload.academic_stage);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.academic_stage = res.value ?? null;
  }

  if (payload.opportunity_preference !== undefined) {
    const res = validateOpportunityPreference(payload.opportunity_preference);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.opportunity_preference = res.value ?? null;
  }

  if (payload.expected_graduation_month !== undefined) {
    const res = validateYearMonth(
      payload.expected_graduation_month,
      'expected_graduation_month',
      'Expected graduation month',
      false
    );
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.expected_graduation_month = res.value ?? null;
  }

  if (payload.cgpa !== undefined || payload.cgpa_scale !== undefined) {
    const res = validateCgpaPair(payload.cgpa, payload.cgpa_scale, '', {
      allowNumericStrings: !options.strictJsonNumbers,
    });
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.cgpa = res.value!.cgpa;
    out.cgpa_scale = res.value!.cgpa_scale;
  }

  if (payload.headline !== undefined) {
    const res = validateStrictString(
      payload.headline,
      'headline',
      'Professional headline',
      EXTENDED_FIELD_MAX_LENGTHS.headline,
      false
    );
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.headline = res.value!;
  }

  if (payload.current_location !== undefined) {
    const res = validateStrictString(
      payload.current_location,
      'current_location',
      'Current location',
      EXTENDED_FIELD_MAX_LENGTHS.current_location,
      false
    );
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.current_location = res.value!;
  }

  if (payload.linkedin_url !== undefined) {
    const res = validateSafeWebUrl(
      payload.linkedin_url,
      'linkedin_url',
      'LinkedIn URL',
      EXTENDED_FIELD_MAX_LENGTHS.linkedin_url,
      false
    );
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.linkedin_url = res.value!;
  }

  if (payload.github_url !== undefined) {
    const res = validateSafeWebUrl(
      payload.github_url,
      'github_url',
      'GitHub URL',
      EXTENDED_FIELD_MAX_LENGTHS.github_url,
      false
    );
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.github_url = res.value!;
  }

  if (payload.other_links !== undefined) {
    const res = validateOtherLinks(payload.other_links);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.other_links = res.value!;
  }

  if (payload.additional_education !== undefined) {
    const res = validateAdditionalEducation(payload.additional_education, options);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.additional_education = res.value!;
  }

  if (payload.work_experiences !== undefined) {
    const res = validateWorkExperiences(payload.work_experiences);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.work_experiences = res.value!;
  }

  if (payload.projects !== undefined) {
    const res = validateProjects(payload.projects);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.projects = res.value!;
  }

  if (payload.activities_awards !== undefined) {
    const res = validateActivitiesAwards(payload.activities_awards);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.activities_awards = res.value!;
  }

  if (payload.detailed_certifications !== undefined) {
    const res = validateDetailedCertifications(payload.detailed_certifications);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.detailed_certifications = res.value!;
  }

  return { valid: true, value: out };
}

const PRIVATE_PROFILE_MUTATION_KEYS = new Set([
  'professional_references',
  'resume_preferences',
]);

export interface PrivateProfileMutationPayload {
  professional_references?: ProfessionalReferenceEntry[];
  resume_preferences?: ResumePreferences;
}

/**
 * Validates client-editable fields of `graduate_private_profiles`.
 * Intentionally rejects client-supplied `profile_photo_path` (server-controlled only
 * via dedicated upload/delete endpoints in Step 5F).
 */
export function validatePrivateProfileMutationPayload(
  payload: unknown
): ValidationResult<PrivateProfileMutationPayload> {
  if (!isPlainObject(payload)) {
    return { valid: false, error: 'Private profile payload must be a JSON object.' };
  }

  const byteSize = measureJsonByteLength(payload);
  if (byteSize > MAX_PRIVATE_PROFILE_PAYLOAD_BYTES) {
    return {
      valid: false,
      error: `Private resume payload exceeds the maximum allowed size (${Math.round(
        MAX_PRIVATE_PROFILE_PAYLOAD_BYTES / 1024
      )} KB).`,
    };
  }

  const unexpected = findUnexpectedKeys(payload, PRIVATE_PROFILE_MUTATION_KEYS);
  if (unexpected.length > 0) {
    return {
      valid: false,
      field: unexpected[0],
      error: `Field "${unexpected[0]}" cannot be modified directly via this payload.`,
    };
  }

  const pdpaCheck = containsSensitiveIdData(payload);
  if (pdpaCheck.blocked) {
    return { valid: false, error: pdpaCheck.reason };
  }

  const out: PrivateProfileMutationPayload = {};
  if (payload.professional_references !== undefined) {
    const res = validateProfessionalReferences(payload.professional_references);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.professional_references = res.value!;
  }
  if (payload.resume_preferences !== undefined) {
    const res = validateResumePreferences(payload.resume_preferences);
    if (!res.valid) return { valid: false, field: res.field, error: res.error };
    out.resume_preferences = res.value!;
  }

  return { valid: true, value: out };
}

// ---------------------------------------------------------------------------
// 6. Legacy Profile Compatibility & Resume Normalisation (Section 10)
// ---------------------------------------------------------------------------

export interface NormalizedResumeEducationItem {
  id: string;
  source: 'primary_legacy' | 'additional';
  institution: string;
  faculty: string;
  qualification: string;
  programme: string;
  graduation_year: number | null;
  expected_graduation_month: string | null;
  start_month: string | null;
  end_month: string | null;
  is_current: boolean;
  transcript_status: string;
  cgpa: number | null;
  cgpa_scale: number | null;
  relevant_coursework: string[];
  academic_honours: string;
}

export interface NormalizedResumeCertificationItem {
  id: string;
  source: 'legacy_flat' | 'detailed';
  name: string;
  issuer: string;
  issue_month: string | null;
  expiry_month: string | null;
  credential_id: string;
  credential_url: string;
}

export interface NormalizedResumeDocumentData {
  full_name: string;
  headline: string;
  email: string;
  phone: string;
  current_location: string;
  portfolio_url: string;
  linkedin_url: string;
  github_url: string;
  other_links: OtherProfessionalLink[];
  career_summary: string;
  academic_stage: AcademicStage | null;
  opportunity_preference: OpportunityPreference | null;
  education: NormalizedResumeEducationItem[];
  work_experiences: WorkExperienceEntry[];
  projects: ProjectEntry[];
  activities_awards: ActivityAwardEntry[];
  certifications: NormalizedResumeCertificationItem[];
  technical_skills: string[];
  practical_skills: string[];
  soft_skills: string[];
  languages: string[];
  references: ProfessionalReferenceEntry[];
  profile_photo_path: string | null;
  resume_preferences: ResumePreferences;
}

function normalizeMatchKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Pure, non-destructive normalisation layer for the future resume builder.
 * - Safely handles legacy `GraduateProfile` records missing all Step 5B.2 columns.
 * - Never duplicates legacy FYP when an equivalent structured project exists.
 * - Never duplicates legacy internship when an equivalent structured experience exists.
 * - Supplements primary education with `additional_education`.
 * - Merges legacy `certifications` strings and `detailed_certifications` without duplicates.
 * - Never mutates or writes back to the source profile object.
 */
export function normalizeProfileForResume(
  profile: Partial<ExtendedGraduateProfile>,
  privateProfile?: Partial<GraduatePrivateProfile> | null
): NormalizedResumeDocumentData {
  // 1. Primary education (legacy flat fields) + additional education
  const education: NormalizedResumeEducationItem[] = [];
  const hasPrimaryEducation = Boolean(
    profile.institution?.trim() || profile.programme?.trim() || profile.qualification_level?.trim()
  );
  if (hasPrimaryEducation) {
    const isExplicitCurrentStage =
      profile.academic_stage === 'active_student' ||
      profile.academic_stage === 'final_year_student';
    const isExplicitCompletedStage =
      profile.academic_stage === 'fresh_graduate' ||
      profile.academic_stage === 'experienced_alumni';
    const isLegacyInProgress =
      profile.transcript_status === 'Final-Year Student (In Progress)';
    const primaryIsCurrent =
      isExplicitCurrentStage || (!isExplicitCompletedStage && isLegacyInProgress);

    education.push({
      id: 'primary-education',
      source: 'primary_legacy',
      institution: (profile.institution || '').trim(),
      faculty: (profile.faculty || '').trim(),
      qualification: (profile.qualification_level || '').trim(),
      programme: (profile.programme || '').trim(),
      graduation_year: typeof profile.graduation_year === 'number' ? profile.graduation_year : null,
      expected_graduation_month: profile.expected_graduation_month ?? null,
      start_month: null,
      end_month: primaryIsCurrent ? (profile.expected_graduation_month ?? null) : null,
      is_current: primaryIsCurrent,
      transcript_status: (profile.transcript_status || '').trim(),
      cgpa: typeof profile.cgpa === 'number' ? profile.cgpa : null,
      cgpa_scale: typeof profile.cgpa_scale === 'number' ? profile.cgpa_scale : null,
      relevant_coursework: [],
      academic_honours: '',
    });
  }

  const additionalEducation = Array.isArray(profile.additional_education)
    ? profile.additional_education
    : [];
  for (const edu of additionalEducation) {
    if (!edu || typeof edu !== 'object') continue;
    education.push({
      id: edu.id,
      source: 'additional',
      institution: edu.institution,
      faculty: '',
      qualification: edu.qualification,
      programme: edu.programme,
      graduation_year: null,
      expected_graduation_month: edu.is_current ? edu.end_month : null,
      start_month: edu.start_month,
      end_month: edu.end_month,
      is_current: Boolean(edu.is_current),
      transcript_status: '',
      cgpa: typeof edu.cgpa === 'number' ? edu.cgpa : null,
      cgpa_scale: typeof edu.cgpa_scale === 'number' ? edu.cgpa_scale : null,
      relevant_coursework: Array.isArray(edu.relevant_coursework) ? [...edu.relevant_coursework] : [],
      academic_honours: edu.academic_honours || '',
    });
  }

  // 2. Work experiences + legacy internship deduplication
  const structuredExperiences: WorkExperienceEntry[] = Array.isArray(profile.work_experiences)
    ? profile.work_experiences.map((exp) => serializeWorkExperienceItem(exp))
    : [];

  const legacyOrg = (profile.internship_org || '').trim();
  const legacyRole = (profile.internship_role || '').trim();
  const legacySummary = (profile.internship_summary || '').trim();
  if (!profile.internship_not_applicable && (legacyOrg || legacyRole)) {
    const legacyOrgKey = normalizeMatchKey(legacyOrg);
    const legacyRoleKey = normalizeMatchKey(legacyRole);
    const hasEquivalentInternship = structuredExperiences.some((exp) => {
      const orgMatch = legacyOrgKey && normalizeMatchKey(exp.organisation) === legacyOrgKey;
      const roleMatch = !legacyRoleKey || normalizeMatchKey(exp.position) === legacyRoleKey;
      return Boolean(orgMatch && (roleMatch || exp.experience_type === 'internship'));
    });

    if (!hasEquivalentInternship) {
      structuredExperiences.push({
        id: 'legacy-internship',
        organisation: legacyOrg,
        position: legacyRole || 'Industrial Training / Intern',
        experience_type: 'internship',
        location: '',
        start_month: '',
        end_month: null,
        is_current: false,
        description: legacySummary,
        highlights: [],
      });
    }
  }

  // 3. Projects + legacy FYP deduplication
  const structuredProjects: ProjectEntry[] = Array.isArray(profile.projects)
    ? profile.projects.map((p) => serializeProjectItem(p))
    : [];

  const legacyFypTitle = (profile.fyp_title || '').trim();
  const legacyFypSummary = (profile.fyp_summary || '').trim();
  if (!profile.fyp_not_applicable && legacyFypTitle) {
    const legacyTitleKey = normalizeMatchKey(legacyFypTitle);
    const hasEquivalentFyp = structuredProjects.some((p) => {
      const titleKey = normalizeMatchKey(p.title);
      return titleKey === legacyTitleKey || (p.category === 'fyp' && titleKey.includes(legacyTitleKey));
    });

    if (!hasEquivalentFyp) {
      structuredProjects.unshift({
        id: 'legacy-fyp',
        title: legacyFypTitle,
        role: 'Final-Year Project Author',
        category: 'fyp',
        start_month: null,
        end_month: null,
        is_ongoing: false,
        description: legacyFypSummary,
        technologies: [],
        url: '',
        highlights: [],
      });
    }
  }

  // 4. Certifications: detailed entries + non-duplicate legacy flat strings
  const certifications: NormalizedResumeCertificationItem[] = [];
  const seenCertNames = new Set<string>();

  const detailedCerts = Array.isArray(profile.detailed_certifications)
    ? profile.detailed_certifications
    : [];
  for (const cert of detailedCerts) {
    if (!cert || typeof cert !== 'object') continue;
    const key = normalizeMatchKey(cert.name);
    if (key) seenCertNames.add(key);
    certifications.push({
      id: cert.id,
      source: 'detailed',
      name: cert.name,
      issuer: cert.issuer,
      issue_month: cert.issue_month || null,
      expiry_month: cert.expiry_month ?? null,
      credential_id: cert.credential_id || '',
      credential_url: cert.credential_url || '',
    });
  }

  const legacyCerts = normalizeDisplayStringList(profile.certifications);
  legacyCerts.forEach((name, idx) => {
    const key = normalizeMatchKey(name);
    if (key && !seenCertNames.has(key)) {
      seenCertNames.add(key);
      certifications.push({
        id: `legacy-cert-${idx + 1}`,
        source: 'legacy_flat',
        name,
        issuer: '',
        issue_month: null,
        expiry_month: null,
        credential_id: '',
        credential_url: '',
      });
    }
  });

  // 5. Private resume fields (strictly optional, safely normalised)
  const resumePreferences = normalizeResumePreferences(privateProfile?.resume_preferences);
  const references: ProfessionalReferenceEntry[] =
    resumePreferences.reference_display_mode === 'show_details' &&
    Array.isArray(privateProfile?.professional_references)
      ? privateProfile.professional_references.filter((r) => r && r.consent_attested === true)
      : [];

  return {
    full_name: (profile.full_name || '').trim(),
    headline: (profile.headline || '').trim(),
    email: (profile.email || '').trim(),
    phone: (profile.phone || '').trim(),
    current_location: (profile.current_location || '').trim(),
    portfolio_url: (profile.portfolio_url || '').trim(),
    linkedin_url: (profile.linkedin_url || '').trim(),
    github_url: (profile.github_url || '').trim(),
    other_links: Array.isArray(profile.other_links)
      ? profile.other_links.map((link) => serializeOtherLinkItem(link))
      : [],
    career_summary: (profile.career_summary || '').trim(),
    academic_stage: profile.academic_stage ?? null,
    opportunity_preference: profile.opportunity_preference ?? null,
    education,
    work_experiences: structuredExperiences,
    projects: structuredProjects,
    activities_awards: Array.isArray(profile.activities_awards)
      ? profile.activities_awards.map((act) => serializeActivityAwardItem(act))
      : [],
    certifications,
    technical_skills: normalizeDisplayStringList(profile.technical_skills),
    practical_skills: normalizeDisplayStringList(profile.practical_skills),
    soft_skills: normalizeDisplayStringList(profile.soft_skills),
    languages: normalizeDisplayStringList(profile.languages),
    references: references.map((ref) => serializeProfessionalReferenceItem(ref)),
    profile_photo_path:
      resumePreferences.show_photo && typeof privateProfile?.profile_photo_path === 'string'
        ? privateProfile.profile_photo_path
        : null,
    resume_preferences: resumePreferences,
  };
}

// ---------------------------------------------------------------------------
// 7. Explicit Allowlist-Based Role Projection & Nested Redaction (Step 5C.1)
// ---------------------------------------------------------------------------

export function serializeOtherLinkItem(raw: OtherProfessionalLink): OtherProfessionalLink {
  return {
    id: String(raw?.id || ''),
    label: String(raw?.label || ''),
    url: String(raw?.url || ''),
  };
}

export function serializeAdditionalEducationItem(
  raw: AdditionalEducationEntry
): AdditionalEducationEntry {
  return {
    id: String(raw?.id || ''),
    institution: String(raw?.institution || ''),
    qualification: String(raw?.qualification || ''),
    programme: String(raw?.programme || ''),
    start_month: raw?.start_month ?? null,
    end_month: raw?.end_month ?? null,
    is_current: Boolean(raw?.is_current),
    cgpa: typeof raw?.cgpa === 'number' ? raw.cgpa : null,
    cgpa_scale: typeof raw?.cgpa_scale === 'number' ? raw.cgpa_scale : null,
    relevant_coursework: normalizeDisplayStringList(raw?.relevant_coursework),
    academic_honours: String(raw?.academic_honours || ''),
  };
}

export function serializeWorkExperienceItem(raw: WorkExperienceEntry): WorkExperienceEntry {
  return {
    id: String(raw?.id || ''),
    organisation: String(raw?.organisation || ''),
    position: String(raw?.position || ''),
    experience_type: (raw?.experience_type || 'full_time') as WorkExperienceType,
    location: String(raw?.location || ''),
    start_month: String(raw?.start_month || ''),
    end_month: raw?.end_month ?? null,
    is_current: Boolean(raw?.is_current),
    description: String(raw?.description || ''),
    highlights: normalizeDisplayStringList(raw?.highlights),
  };
}

export function serializeProjectItem(raw: ProjectEntry): ProjectEntry {
  return {
    id: String(raw?.id || ''),
    title: String(raw?.title || ''),
    role: String(raw?.role || ''),
    category: (raw?.category || 'academic') as ProjectCategory,
    start_month: raw?.start_month ?? null,
    end_month: raw?.end_month ?? null,
    is_ongoing: Boolean(raw?.is_ongoing),
    description: String(raw?.description || ''),
    technologies: normalizeDisplayStringList(raw?.technologies),
    url: String(raw?.url || ''),
    highlights: normalizeDisplayStringList(raw?.highlights),
  };
}

export function serializeActivityAwardItem(raw: ActivityAwardEntry): ActivityAwardEntry {
  return {
    id: String(raw?.id || ''),
    title: String(raw?.title || ''),
    category: (raw?.category || 'extracurricular') as ActivityAwardCategory,
    organisation: String(raw?.organisation || ''),
    role: String(raw?.role || ''),
    start_month: raw?.start_month ?? null,
    end_month: raw?.end_month ?? null,
    is_ongoing: Boolean(raw?.is_ongoing),
    description: String(raw?.description || ''),
    achievement: String(raw?.achievement || ''),
  };
}

export function serializeDetailedCertificationItem(
  raw: DetailedCertificationEntry
): DetailedCertificationEntry {
  return {
    id: String(raw?.id || ''),
    name: String(raw?.name || ''),
    issuer: String(raw?.issuer || ''),
    issue_month: raw?.issue_month ?? null,
    expiry_month: raw?.expiry_month ?? null,
    credential_id: String(raw?.credential_id || ''),
    credential_url: String(raw?.credential_url || ''),
  };
}

export function serializeProfessionalReferenceItem(
  raw: ProfessionalReferenceEntry
): ProfessionalReferenceEntry {
  return {
    id: String(raw?.id || ''),
    name: String(raw?.name || ''),
    position: String(raw?.position || ''),
    organisation: String(raw?.organisation || ''),
    relationship: String(raw?.relationship || ''),
    email: String(raw?.email || ''),
    phone: String(raw?.phone || ''),
    consent_attested: Boolean(raw?.consent_attested),
    consent_attested_at: raw?.consent_attested_at ?? null,
  };
}

function serializeNestedArrayFields(projected: Record<string, unknown>): void {
  if (Array.isArray(projected.other_links)) {
    projected.other_links = (projected.other_links as OtherProfessionalLink[])
      .filter((item) => item && typeof item === 'object')
      .map(serializeOtherLinkItem);
  }
  if (Array.isArray(projected.additional_education)) {
    projected.additional_education = (projected.additional_education as AdditionalEducationEntry[])
      .filter((item) => item && typeof item === 'object')
      .map(serializeAdditionalEducationItem);
  }
  if (Array.isArray(projected.work_experiences)) {
    projected.work_experiences = (projected.work_experiences as WorkExperienceEntry[])
      .filter((item) => item && typeof item === 'object')
      .map(serializeWorkExperienceItem);
  }
  if (Array.isArray(projected.projects)) {
    projected.projects = (projected.projects as ProjectEntry[])
      .filter((item) => item && typeof item === 'object')
      .map(serializeProjectItem);
  }
  if (Array.isArray(projected.activities_awards)) {
    projected.activities_awards = (projected.activities_awards as ActivityAwardEntry[])
      .filter((item) => item && typeof item === 'object')
      .map(serializeActivityAwardItem);
  }
  if (Array.isArray(projected.detailed_certifications)) {
    projected.detailed_certifications = (
      projected.detailed_certifications as DetailedCertificationEntry[]
    )
      .filter((item) => item && typeof item === 'object')
      .map(serializeDetailedCertificationItem);
  }
}

function pickAllowedKeys<T extends Record<string, unknown>>(
  source: T,
  allowlist: readonly string[]
): Record<string, unknown> {
  const projected: Record<string, unknown> = {};
  for (const key of allowlist) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      projected[key] = source[key];
    }
  }
  return projected;
}

/**
 * Strips accidental embedded contact details (emails, phone numbers) and external
 * URLs from free-text fields before returning a masked employer preview.
 */
export function redactNestedTextForEmployerMasked(raw: string): string {
  return scrubContactInfoFromText(raw);
}

/**
 * Explicitly constructs redacted nested JSONB arrays (`projects`, `activities_awards`,
 * `detailed_certifications`) and scrubs permitted free-text fields for masked employer
 * previews using strict field allowlists (ZERO object spreading so unexpected future
 * nested properties are always dropped).
 */
export function redactStructuredFieldsForEmployerMasked(
  maskedRecord: Record<string, unknown>
): Record<string, unknown> {
  const out = pickAllowedKeys(maskedRecord, EMPLOYER_MASKED_PROFILE_ALLOWLIST);

  if (Array.isArray(out.projects)) {
    out.projects = (out.projects as ProjectEntry[])
      .filter((project) => project && typeof project === 'object')
      .map((project) => ({
        id: String(project.id || ''),
        title: redactNestedTextForEmployerMasked(String(project.title || '')),
        role: redactNestedTextForEmployerMasked(String(project.role || '')),
        category: (project.category || 'academic') as ProjectCategory,
        start_month: project.start_month ?? null,
        end_month: project.end_month ?? null,
        is_ongoing: Boolean(project.is_ongoing),
        description: redactNestedTextForEmployerMasked(String(project.description || '')),
        technologies: normalizeDisplayStringList(project.technologies).map(
          redactNestedTextForEmployerMasked
        ),
        // Direct project/repository URLs can identify the candidate and are stripped in masked previews
        url: '',
        highlights: Array.isArray(project.highlights)
          ? project.highlights.map((h) => redactNestedTextForEmployerMasked(String(h)))
          : [],
      }));
  }

  if (Array.isArray(out.activities_awards)) {
    out.activities_awards = (out.activities_awards as ActivityAwardEntry[])
      .filter((act) => act && typeof act === 'object')
      .map((act) => ({
        id: String(act.id || ''),
        title: redactNestedTextForEmployerMasked(String(act.title || '')),
        category: (act.category || 'extracurricular') as ActivityAwardCategory,
        organisation: redactNestedTextForEmployerMasked(String(act.organisation || '')),
        role: redactNestedTextForEmployerMasked(String(act.role || '')),
        start_month: act.start_month ?? null,
        end_month: act.end_month ?? null,
        is_ongoing: Boolean(act.is_ongoing),
        description: redactNestedTextForEmployerMasked(String(act.description || '')),
        achievement: redactNestedTextForEmployerMasked(String(act.achievement || '')),
      }));
  }

  if (Array.isArray(out.detailed_certifications)) {
    out.detailed_certifications = (out.detailed_certifications as DetailedCertificationEntry[])
      .filter((cert) => cert && typeof cert === 'object')
      .map((cert) => ({
        id: String(cert.id || ''),
        name: redactNestedTextForEmployerMasked(String(cert.name || '')),
        issuer: redactNestedTextForEmployerMasked(String(cert.issuer || '')),
        issue_month: cert.issue_month ?? null,
        expiry_month: cert.expiry_month ?? null,
        // Credential IDs and verification URLs can expose candidate identity/accounts
        credential_id: '',
        credential_url: '',
      }));
  }

  for (const textKey of [
    'full_name',
    'institution',
    'faculty',
    'programme',
    'headline',
    'career_summary',
    'fyp_title',
    'fyp_summary',
    'internship_summary',
    'preferred_field',
    'preferred_location',
  ] as const) {
    if (typeof out[textKey] === 'string') {
      out[textKey] = redactNestedTextForEmployerMasked(out[textKey] as string);
    }
  }

  for (const listKey of [
    'technical_skills',
    'practical_skills',
    'soft_skills',
    'certifications',
    'languages',
  ] as const) {
    if (Array.isArray(out[listKey])) {
      out[listKey] = normalizeDisplayStringList(out[listKey]).map(
        redactNestedTextForEmployerMasked
      );
    }
  }

  if (typeof out.availability === 'string') {
    const trimmed = out.availability.trim();
    out.availability = isStandardAvailability(trimmed)
      ? trimmed
      : redactNestedTextForEmployerMasked(trimmed);
  }
  if (typeof out.experience_years === 'string') {
    const trimmed = out.experience_years.trim();
    out.experience_years = isStandardExperienceYears(trimmed)
      ? trimmed
      : redactNestedTextForEmployerMasked(trimmed);
  }
  if (out.qualification_level !== undefined) {
    out.qualification_level = sanitizeQualificationLevelEnum(out.qualification_level);
  }
  if (out.transcript_status !== undefined) {
    out.transcript_status = sanitizeTranscriptStatusEnum(out.transcript_status);
  }
  if (out.employment_status !== undefined) {
    out.employment_status = sanitizeEmploymentStatusEnum(out.employment_status);
  }

  return out;
}

/**
 * Projects a graduate profile using strict role-specific field allowlists at both
 * top-level and nested-object levels.
 * - Unauthenticated ('public') callers receive `null`.
 * - 'employer_masked' requires BOTH `account_consent === true` AND
 *   `employer_preview_consent === true`, excludes direct contact/social links/
 *   current_location, excludes CGPA/additional_education/work_experiences (which
 *   require additional consent or an authorised referral), applies explicit nested
 *   JSONB allowlisting & redaction, and masks email & phone.
 * - Non-owner callers NEVER receive `professional_references`, `profile_photo_path`,
 *   or `resume_preferences`, even if accidentally attached to an input object.
 */
export function projectProfileForRole(
  profile: ExtendedGraduateProfile & Partial<GraduatePrivateProfile>,
  viewerRole: ProfileViewerRole
): Record<string, unknown> | null {
  if (viewerRole === 'public') {
    return null;
  }

  const record = profile as unknown as Record<string, unknown>;

  if (viewerRole === 'owner') {
    const projected = pickAllowedKeys(record, OWNER_PROFILE_ALLOWLIST);
    serializeNestedArrayFields(projected);
    return projected;
  }

  if (viewerRole === 'cedec_admin') {
    const projected = pickAllowedKeys(record, CEDEC_PROFILE_ALLOWLIST);
    serializeNestedArrayFields(projected);
    return projected;
  }

  if (viewerRole === 'employer_referral') {
    const projected = pickAllowedKeys(record, EMPLOYER_REFERRAL_PROFILE_ALLOWLIST);
    serializeNestedArrayFields(projected);
    return projected;
  }

  // employer_masked: fail-closed unless BOTH account_consent and employer_preview_consent are strictly true
  if (profile.account_consent !== true || profile.employer_preview_consent !== true) {
    return null;
  }
  const masked = redactStructuredFieldsForEmployerMasked(
    pickAllowedKeys(record, EMPLOYER_MASKED_PROFILE_ALLOWLIST)
  );
  masked.email = maskEmail(profile.email);
  masked.phone = maskPhone(profile.phone);
  masked.portfolio_url = '';
  masked.is_masked_preview = true;
  return masked;
}

/**
 * Internal server-side private profile projection strictly for the authenticated
 * graduate owner (explicit field allowlists, zero object spreading).
 * Note: Browser API responses MUST use `serializePrivateProfileForOwnerClient` so
 * raw `profile_photo_path` storage paths are NEVER returned to browser clients.
 */
export function projectPrivateProfileForOwner(
  privateProfile: GraduatePrivateProfile | null | undefined,
  authenticatedUserId: string,
  authenticatedRole: string
): GraduatePrivateProfile | null {
  if (!privateProfile || authenticatedRole !== 'graduate') {
    return null;
  }
  if (privateProfile.user_id !== authenticatedUserId) {
    return null;
  }
  return {
    graduate_id: String(privateProfile.graduate_id || ''),
    user_id: String(privateProfile.user_id || ''),
    professional_references: Array.isArray(privateProfile.professional_references)
      ? privateProfile.professional_references
          .filter((r) => r && typeof r === 'object')
          .map(serializeProfessionalReferenceItem)
      : [],
    profile_photo_path: privateProfile.profile_photo_path ?? null,
    resume_preferences: normalizeResumePreferences(privateProfile.resume_preferences),
    updated_at: String(privateProfile.updated_at || ''),
  };
}
