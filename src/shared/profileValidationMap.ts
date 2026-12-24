/**
 * Strict allowlist-based server validation error path mapper (VAL-5C-002).
 *
 * Maps trusted backend `field` identifiers (scalar or structured array paths such as
 * `additional_education[0].cgpa`, `work_experiences[1].start_month`, `projects[0].url`,
 * or `professional_references[0].consent_attested`) to exact Profile Editor sections,
 * scalar controls, or structured entry targets.
 *
 * Untrusted, malformed, or unknown field paths always return `null` so the UI never
 * interpolates server paths into raw selectors or HTML.
 */

export type ProfileEditorSectionId =
  | 'personal'
  | 'academic'
  | 'preferences'
  | 'work'
  | 'projects'
  | 'activities'
  | 'skills'
  | 'links'
  | 'references';

export type ValidatedScalarFieldKey =
  | 'full_name'
  | 'phone'
  | 'headline'
  | 'current_location'
  | 'career_summary'
  | 'institution'
  | 'faculty'
  | 'programme'
  | 'graduation_year'
  | 'expected_graduation_month'
  | 'cgpa'
  | 'preferred_field'
  | 'expected_salary_rm'
  | 'internship_org'
  | 'internship_role'
  | 'internship_summary'
  | 'fyp_title'
  | 'fyp_summary'
  | 'portfolio_url'
  | 'linkedin_url'
  | 'github_url';

export type StructuredArrayFieldKey =
  | 'additional_education'
  | 'work_experiences'
  | 'projects'
  | 'activities_awards'
  | 'detailed_certifications'
  | 'other_links'
  | 'professional_references';

export interface StructuredExternalError {
  triggerId: number;
  index: number | null;
  field: string | null;
  message: string;
}

export type ParsedServerFieldTarget =
  | {
      kind: 'scalar';
      section: ProfileEditorSectionId;
      fieldKey: ValidatedScalarFieldKey | null;
      elementId: string;
    }
  | {
      kind: 'structured';
      section: ProfileEditorSectionId;
      arrayKey: StructuredArrayFieldKey;
      index: number | null;
      subField: string | null;
    };

const SCALAR_SERVER_FIELD_MAP: Record<
  string,
  { section: ProfileEditorSectionId; fieldKey: ValidatedScalarFieldKey | null; elementId: string }
> = {
  full_name: { section: 'personal', fieldKey: 'full_name', elementId: 'prof-name' },
  phone: { section: 'personal', fieldKey: 'phone', elementId: 'prof-phone' },
  headline: { section: 'personal', fieldKey: 'headline', elementId: 'prof-headline' },
  current_location: {
    section: 'personal',
    fieldKey: 'current_location',
    elementId: 'prof-current-location',
  },
  career_summary: { section: 'personal', fieldKey: 'career_summary', elementId: 'prof-summary' },

  institution: { section: 'academic', fieldKey: 'institution', elementId: 'prof-inst' },
  faculty: { section: 'academic', fieldKey: 'faculty', elementId: 'prof-fac' },
  qualification_level: { section: 'academic', fieldKey: null, elementId: 'prof-qual' },
  programme: { section: 'academic', fieldKey: 'programme', elementId: 'prof-prog' },
  graduation_year: { section: 'academic', fieldKey: 'graduation_year', elementId: 'prof-year' },
  transcript_status: { section: 'academic', fieldKey: null, elementId: 'prof-trans' },
  academic_stage: { section: 'academic', fieldKey: null, elementId: 'prof-academic-stage' },
  expected_graduation_month: {
    section: 'academic',
    fieldKey: 'expected_graduation_month',
    elementId: 'prof-exp-grad-month',
  },
  cgpa: { section: 'academic', fieldKey: 'cgpa', elementId: 'prof-cgpa' },
  cgpa_scale: { section: 'academic', fieldKey: 'cgpa', elementId: 'prof-cgpa-scale' },

  opportunity_preference: {
    section: 'preferences',
    fieldKey: null,
    elementId: 'prof-opp-pref',
  },
  employment_status: { section: 'preferences', fieldKey: null, elementId: 'prof-emp-status' },
  preferred_field: {
    section: 'preferences',
    fieldKey: 'preferred_field',
    elementId: 'prof-field',
  },
  preferred_location: { section: 'preferences', fieldKey: null, elementId: 'prof-loc' },
  availability: { section: 'preferences', fieldKey: null, elementId: 'prof-avail' },
  experience_years: { section: 'preferences', fieldKey: null, elementId: 'prof-exp' },
  expected_salary_rm: {
    section: 'preferences',
    fieldKey: 'expected_salary_rm',
    elementId: 'prof-sal',
  },

  internship_org: { section: 'work', fieldKey: 'internship_org', elementId: 'prof-int-org' },
  internship_role: { section: 'work', fieldKey: 'internship_role', elementId: 'prof-int-role' },
  internship_summary: {
    section: 'work',
    fieldKey: 'internship_summary',
    elementId: 'prof-int-summary',
  },

  fyp_title: { section: 'projects', fieldKey: 'fyp_title', elementId: 'prof-fyp-title' },
  fyp_summary: { section: 'projects', fieldKey: 'fyp_summary', elementId: 'prof-fyp-summary' },

  technical_skills: { section: 'skills', fieldKey: null, elementId: 'prof-tech-skills' },
  practical_skills: { section: 'skills', fieldKey: null, elementId: 'prof-prac-skills' },
  soft_skills: { section: 'skills', fieldKey: null, elementId: 'prof-soft-skills' },
  languages: { section: 'skills', fieldKey: null, elementId: 'prof-tech-skills' },
  certifications: { section: 'skills', fieldKey: null, elementId: 'prof-certs' },

  portfolio_url: { section: 'links', fieldKey: 'portfolio_url', elementId: 'prof-url' },
  linkedin_url: { section: 'links', fieldKey: 'linkedin_url', elementId: 'prof-linkedin' },
  github_url: { section: 'links', fieldKey: 'github_url', elementId: 'prof-github' },
};

const STRUCTURED_ARRAY_ALLOWLIST: Record<
  StructuredArrayFieldKey,
  { section: ProfileEditorSectionId; subFields: ReadonlySet<string> }
> = {
  additional_education: {
    section: 'academic',
    subFields: new Set([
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
  },
  work_experiences: {
    section: 'work',
    subFields: new Set([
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
  },
  projects: {
    section: 'projects',
    subFields: new Set([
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
  },
  activities_awards: {
    section: 'activities',
    subFields: new Set([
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
  },
  detailed_certifications: {
    section: 'skills',
    subFields: new Set([
      'id',
      'name',
      'issuer',
      'issue_month',
      'expiry_month',
      'credential_id',
      'credential_url',
    ]),
  },
  other_links: {
    section: 'links',
    subFields: new Set(['id', 'label', 'url']),
  },
  professional_references: {
    section: 'references',
    subFields: new Set([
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
  },
};

const INDEXED_PATH_RE = /^([a-z_]+)\[(\d{1,2})\](?:\.([a-z_]+))?$/;
const MAX_FIELD_PATH_LEN = 120;

export function parseTrustedServerFieldPath(rawField: unknown): ParsedServerFieldTarget | null {
  if (typeof rawField !== 'string') return null;
  const trimmed = rawField.trim();
  if (!trimmed || trimmed.length > MAX_FIELD_PATH_LEN) return null;

  // Reject prototype-pollution tokens or unsafe characters immediately
  if (
    trimmed.includes('__proto__') ||
    trimmed.includes('constructor') ||
    trimmed.includes('prototype') ||
    /[\s<>"'`;(){}]/.test(trimmed)
  ) {
    return null;
  }

  // 1. Direct scalar field allowlist match
  if (Object.prototype.hasOwnProperty.call(SCALAR_SERVER_FIELD_MAP, trimmed)) {
    const meta = SCALAR_SERVER_FIELD_MAP[trimmed];
    return {
      kind: 'scalar',
      section: meta.section,
      fieldKey: meta.fieldKey,
      elementId: meta.elementId,
    };
  }

  // 2. Top-level structured array allowlist match (e.g. "additional_education", "professional_references")
  if (Object.prototype.hasOwnProperty.call(STRUCTURED_ARRAY_ALLOWLIST, trimmed)) {
    const arrayKey = trimmed as StructuredArrayFieldKey;
    return {
      kind: 'structured',
      section: STRUCTURED_ARRAY_ALLOWLIST[arrayKey].section,
      arrayKey,
      index: null,
      subField: null,
    };
  }

  // 3. Indexed structured entry match (e.g. "additional_education[0].cgpa")
  const match = INDEXED_PATH_RE.exec(trimmed);
  if (!match) return null;

  const [, rawArrayKey, rawIndex, rawSubField] = match;
  if (!Object.prototype.hasOwnProperty.call(STRUCTURED_ARRAY_ALLOWLIST, rawArrayKey)) {
    return null;
  }

  const arrayKey = rawArrayKey as StructuredArrayFieldKey;
  const config = STRUCTURED_ARRAY_ALLOWLIST[arrayKey];
  const index = Number(rawIndex);
  if (!Number.isInteger(index) || index < 0 || index >= 50) {
    return null;
  }

  if (rawSubField !== undefined) {
    if (!config.subFields.has(rawSubField)) {
      return null;
    }
    return {
      kind: 'structured',
      section: config.section,
      arrayKey,
      index,
      subField: rawSubField,
    };
  }

  return {
    kind: 'structured',
    section: config.section,
    arrayKey,
    index,
    subField: null,
  };
}
