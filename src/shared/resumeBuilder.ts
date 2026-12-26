import type { GraduateProfile } from './types.ts';
import {
  ACADEMIC_STAGE_VALUES,
  ACTIVITY_AWARD_CATEGORIES,
  ACTIVITY_AWARD_CATEGORY_LABELS,
  OPPORTUNITY_PREFERENCE_VALUES,
  PROJECT_CATEGORIES,
  PROJECT_CATEGORY_LABELS,
  RESUME_TEMPLATE_IDS,
  WORK_EXPERIENCE_TYPES,
  WORK_EXPERIENCE_TYPE_LABELS,
  type AcademicStage,
  type ActivityAwardCategory,
  type ActivityAwardEntry,
  type AdditionalEducationEntry,
  type DetailedCertificationEntry,
  type ExtendedGraduateProfileFields,
  type OpportunityPreference,
  type OtherProfessionalLink,
  type ProfessionalReferenceEntry,
  type ProjectCategory,
  type ProjectEntry,
  type ResumePreferences,
  type ResumeReferenceDisplayMode,
  type ResumeSectionId,
  type ResumeTemplateId,
  type WorkExperienceEntry,
  type WorkExperienceType,
} from './profileContracts.ts';
import {
  inspectStoredResumePreferences,
  normalizeProfileForResume,
  serializeActivityAwardItem,
  serializeAdditionalEducationItem,
  serializeDetailedCertificationItem,
  serializeOtherLinkItem,
  serializeProfessionalReferenceItem,
  serializeProjectItem,
  serializeWorkExperienceItem,
  validateResumePreferences,
  type NormalizedResumeDocumentData,
  type StoredResumePreferencesStatus,
} from './profileFoundation.ts';
import {
  areResumePreferencesEqual,
  RESUME_COLOR_THEME_TOKENS,
  RESUME_TEMPLATE_DEFAULTS,
} from './resumeTemplateDefaults.ts';
import { isValidEmailAddress, validatePortfolioUrl } from './logic.ts';
import { getQualificationLabel, TRANSLATIONS, type Locale } from './i18n.ts';

export type ResumeTemplateLayout = 'single_column' | 'two_column';

export interface ResumeTemplateMetadata {
  id: ResumeTemplateId;
  layout: ResumeTemplateLayout;
  atsSafe: boolean;
  defaultSectionOrder: readonly ResumeSectionId[];
  sidebarSections?: readonly ResumeSectionId[];
  primaryColor: string;
  accentColor: string;
  fontClass: 'sans' | 'serif' | 'technical';
}

/**
 * Explicitly allowlisted printable reference item for the owner's resume document.
 * NEVER includes `consent_attested`, `consent_attested_at`, `user_id`, or private metadata.
 * `id` is used strictly as an internal React key and is NEVER printed in the document.
 */
export interface SafePrintableReferenceItem {
  id: string;
  name: string;
  position: string;
  organisation: string;
  relationship: string;
  email: string;
  phone: string;
}

export type EffectiveReferenceDisplayState = 'hidden' | 'upon_request' | 'details';

export interface SafeResumeLink {
  label: string;
  url: string;
  displayUrl: string;
  kind: 'portfolio' | 'linkedin' | 'github' | 'other';
}

export type ResumeEducationTimelineStatus = 'current' | 'completed' | 'ambiguous';

export interface SafeResumeEducationItem {
  id: string;
  institution: string;
  faculty: string;
  qualification_level: string;
  programme: string;
  start_month: string;
  end_month: string;
  expected_graduation_month: string;
  graduation_year: number | null;
  is_current: boolean;
  timeline_status: ResumeEducationTimelineStatus;
  is_primary: boolean;
  cgpa: number | null;
  cgpa_scale: number | null;
  honours_or_awards: string;
  relevant_coursework: string[];
  transcript_status: string;
}

export interface SafeResumeExperienceItem {
  id: string;
  organisation: string;
  role_title: string;
  experience_type: WorkExperienceType;
  location: string;
  start_month: string;
  end_month: string;
  is_current: boolean;
  summary: string;
  highlights: string[];
}

export interface SafeResumeProjectItem {
  id: string;
  title: string;
  category: ProjectCategory;
  role: string;
  start_month: string;
  end_month: string;
  is_ongoing: boolean;
  summary: string;
  highlights: string[];
  technologies: string[];
  url: string;
  displayUrl: string;
}

export interface SafeResumeActivityItem {
  id: string;
  title: string;
  organisation: string;
  role: string;
  category: ActivityAwardCategory;
  start_month: string;
  end_month: string;
  is_ongoing: boolean;
  summary: string;
  achievement: string;
}

export interface SafeResumeCertificationItem {
  id: string;
  name: string;
  issuer: string;
  issue_month: string;
  expiry_month: string;
  credential_url: string;
  displayUrl: string;
}

export interface SafeResumeDocumentData {
  full_name: string;
  headline: string;
  email: string;
  phone: string;
  current_location: string;
  academic_stage: string;
  is_current_student: boolean;
  expected_graduation_month: string;
  career_summary: string;
  links: SafeResumeLink[];
  education: SafeResumeEducationItem[];
  work_experiences: SafeResumeExperienceItem[];
  projects: SafeResumeProjectItem[];
  activities_awards: SafeResumeActivityItem[];
  certifications: SafeResumeCertificationItem[];
  skills: {
    technical: string[];
    practical: string[];
    soft: string[];
  };
  languages: string[];
  hasAnyProfileContent: boolean;
  references: readonly [];
}

/**
 * Single source of truth for the eight resume templates, derived from
 * RESUME_TEMPLATE_DEFAULTS (src/shared/resumeTemplateDefaults.ts).
 * Order and IDs match RESUME_TEMPLATE_IDS from src/shared/profileContracts.ts.
 */
export const RESUME_TEMPLATE_METADATA: readonly ResumeTemplateMetadata[] =
  RESUME_TEMPLATE_IDS.map((id) => {
    const spec = RESUME_TEMPLATE_DEFAULTS[id];
    const theme = RESUME_COLOR_THEME_TOKENS[spec.color_theme];
    return {
      id: spec.id,
      layout: spec.layout,
      atsSafe: spec.atsSafe,
      defaultSectionOrder: spec.defaultSectionOrder,
      ...(spec.sidebarSections ? { sidebarSections: spec.sidebarSections } : {}),
      primaryColor: theme.primary,
      accentColor: theme.accent,
      fontClass: spec.fontClass,
    };
  });

export const DEFAULT_RESUME_TEMPLATE_ID: ResumeTemplateId = 'ats_friendly';

export function getResumeTemplateMetadata(id: ResumeTemplateId): ResumeTemplateMetadata {
  return (
    RESUME_TEMPLATE_METADATA.find((item) => item.id === id) ||
    RESUME_TEMPLATE_METADATA[0]
  );
}

export function isValidResumeTemplateId(value: unknown): value is ResumeTemplateId {
  return (
    typeof value === 'string' &&
    (RESUME_TEMPLATE_IDS as readonly string[]).includes(value)
  );
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function cleanStringList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/**
 * Validates an external resume URL strictly using validatePortfolioUrl and additional
 * resume-safety rules:
 * - Requires http: or https: scheme only.
 * - Checks validatePortfolioUrl(trimmed).valid and uses its normalized URL.
 * - Rejects embedded credentials (username/password), localhost, loopback/IP literals,
 *   local-only domains, whitespace, and malformed hostnames.
 */
export function sanitizeResumeExternalUrl(raw: unknown): string {
  const trimmed = cleanText(raw);
  if (!trimmed || /\s/.test(trimmed)) return '';
  const check = validatePortfolioUrl(trimmed);
  if (!check.valid || !check.normalized) return '';
  try {
    const parsed = new URL(check.normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';

    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      !host.includes('.') ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.startsWith('.') ||
      host.endsWith('.') ||
      host.includes('..') ||
      host.startsWith('[') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    ) {
      return '';
    }

    const labels = host.split('.');
    if (labels.some((label) => !label || !/^[a-z0-9-]+$/i.test(label) || label.startsWith('-') || label.endsWith('-'))) {
      return '';
    }
    const tld = labels[labels.length - 1];
    if (tld.length < 2) return '';

    return parsed.toString();
  } catch {
    return '';
  }
}

export function formatResumeDisplayUrl(url: string): string {
  const cleaned = url.trim();
  if (!cleaned) return '';
  return cleaned.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * Parses a YYYY-MM string into a comparable numeric key (YYYY * 100 + MM),
 * or -1 when empty/invalid.
 */
function parseYearMonthSortKey(ym: string | undefined | null): number {
  if (typeof ym !== 'string') return -1;
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym.trim());
  if (!match) return -1;
  return Number(match[1]) * 100 + Number(match[2]);
}

function parseYearSortKey(year: number | null | undefined): number {
  if (typeof year !== 'number' || !Number.isFinite(year) || year < 1900 || year > 2100) {
    return -1;
  }
  return Math.trunc(year) * 100 + 12;
}

/**
 * Formats a YYYY-MM value into a localized concise month-year label (e.g., "Jun 2026" / "Mei 2026").
 * Falls back safely to raw trimmed text if not strictly YYYY-MM.
 */
export function formatResumeYearMonth(ym: string | undefined | null, locale: Locale): string {
  const raw = cleanText(ym);
  if (!raw) return '';
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(raw);
  if (!match) return raw;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const months = TRANSLATIONS[locale].resumeBuilder.monthsShort;
  const monthName = months[monthIdx] || match[2];
  return `${monthName} ${year}`;
}

export function formatResumeDateRange(
  startMonth: string,
  endMonth: string,
  isCurrentOrOngoing: boolean,
  locale: Locale,
  ongoingKind: 'present' | 'ongoing' = 'present'
): string {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const startLabel = formatResumeYearMonth(startMonth, locale);
  const endLabel = isCurrentOrOngoing
    ? ongoingKind === 'ongoing'
      ? rb.labels.ongoing
      : rb.labels.present
    : formatResumeYearMonth(endMonth, locale);

  if (startLabel && endLabel) {
    return `${startLabel} – ${endLabel}`;
  }
  if (startLabel) return startLabel;
  if (endLabel) return endLabel;
  return '';
}

export function formatCgpaDisplay(
  cgpa: number | null | undefined,
  scale: number | null | undefined,
  locale: Locale
): string {
  if (typeof cgpa !== 'number' || !Number.isFinite(cgpa)) return '';
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const formattedCgpa = cgpa.toFixed(2);
  if (typeof scale === 'number' && Number.isFinite(scale) && scale > 0) {
    return `${rb.labels.cgpaPrefix} ${formattedCgpa} / ${scale.toFixed(2)}`;
  }
  return `${rb.labels.cgpaPrefix} ${formattedCgpa}`;
}

/**
 * Formats education timeline cleanly across current students, completed qualifications,
 * and ambiguous/conflicting legacy records without inventing dates or misrepresenting
 * an old expected graduation month as a confirmed completion date.
 */
export function formatEducationTimeline(
  edu: SafeResumeEducationItem,
  locale: Locale
): string {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const startLabel = formatResumeYearMonth(edu.start_month, locale);
  const endLabel = formatResumeYearMonth(edu.end_month, locale);
  const expectedMonthLabel = formatResumeYearMonth(edu.expected_graduation_month, locale);

  if (edu.timeline_status === 'current') {
    const expectedPart = expectedMonthLabel
      ? `${rb.labels.expectedGraduationPrefix} ${expectedMonthLabel}`
      : edu.graduation_year
      ? `${rb.labels.expectedGraduationPrefix} ${edu.graduation_year}`
      : rb.labels.inProgress;

    if (startLabel && expectedPart !== rb.labels.inProgress) {
      return `${startLabel} – ${expectedPart}`;
    }
    if (startLabel) {
      return `${startLabel} – ${rb.labels.present}`;
    }
    return expectedPart;
  }

  if (edu.timeline_status === 'ambiguous') {
    if (startLabel && endLabel) {
      return `${startLabel} – ${endLabel}`;
    }
    if (edu.graduation_year) {
      return String(edu.graduation_year);
    }
    if (expectedMonthLabel) {
      return `${rb.labels.targetGraduationPrefix} ${expectedMonthLabel}`;
    }
    if (endLabel) return endLabel;
    if (startLabel) return startLabel;
    return '';
  }

  // Confirmed completed qualification: never treat expected_graduation_month as completion
  if (startLabel && endLabel) {
    return `${startLabel} – ${endLabel}`;
  }
  if (endLabel) return endLabel;
  if (edu.graduation_year) {
    return `${rb.labels.graduatedShortPrefix} ${edu.graduation_year}`;
  }
  if (startLabel) return startLabel;
  return '';
}

export function getWorkExperienceTypeLabel(
  type: WorkExperienceType,
  locale: Locale
): string {
  const entry = WORK_EXPERIENCE_TYPE_LABELS[type];
  return entry ? entry[locale] : '';
}

export function getProjectCategoryLabel(
  category: ProjectCategory,
  locale: Locale
): string {
  const entry = PROJECT_CATEGORY_LABELS[category];
  return entry ? entry[locale] : '';
}

export function getActivityCategoryLabel(
  category: ActivityAwardCategory,
  locale: Locale
): string {
  const entry = ACTIVITY_AWARD_CATEGORY_LABELS[category];
  return entry ? entry[locale] : '';
}

export function formatCertificationDates(
  cert: SafeResumeCertificationItem,
  locale: Locale
): string {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const issued = formatResumeYearMonth(cert.issue_month, locale);
  const expires = formatResumeYearMonth(cert.expiry_month, locale);
  const parts: string[] = [];
  if (issued) parts.push(`${rb.labels.issuedPrefix} ${issued}`);
  if (expires) parts.push(`${rb.labels.expiresPrefix} ${expires}`);
  return parts.join(' · ');
}

function buildSafeLinks(
  normalized: NormalizedResumeDocumentData,
  locale: Locale
): SafeResumeLink[] {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const out: SafeResumeLink[] = [];
  const seenUrls = new Set<string>();

  const pushLink = (
    rawUrl: unknown,
    label: string,
    kind: SafeResumeLink['kind']
  ) => {
    const safeUrl = sanitizeResumeExternalUrl(rawUrl);
    if (!safeUrl) return;
    const dedupKey = safeUrl.toLowerCase().replace(/\/+$/, '');
    if (seenUrls.has(dedupKey)) return;
    seenUrls.add(dedupKey);
    out.push({
      label: label.trim() || rb.labels.websiteLabel,
      url: safeUrl,
      displayUrl: formatResumeDisplayUrl(safeUrl),
      kind,
    });
  };

  pushLink(normalized.portfolio_url, rb.labels.portfolioLabel, 'portfolio');
  pushLink(normalized.linkedin_url, rb.labels.linkedinLabel, 'linkedin');
  pushLink(normalized.github_url, rb.labels.githubLabel, 'github');

  for (const extra of normalized.other_links || []) {
    pushLink(extra.url, cleanText(extra.label) || rb.labels.websiteLabel, 'other');
  }

  return out;
}

/**
 * Projects a graduate's saved core + extended profile into a strict, privacy-safe,
 * deterministically ordered Step 5D resume document.
 *
 * Security & privacy invariants:
 * - NEVER accepts or includes private professional references (`references` is always `[]`).
 * - NEVER includes `profile_photo_path`, `resume_preferences`, `user_id`, `id`, `password_hash`,
 *   consent flags, completion_score, verification flags, or internal timestamps.
 * - Omits `credential_id` on certifications by default in Step 5D.
 * - Strictly separates `current_location` from `preferred_location`.
 * - Never mutates input profile or extended objects.
 */
export function buildSafeResumeDocumentData(
  profile: Partial<GraduateProfile> | null | undefined,
  extended: Partial<ExtendedGraduateProfileFields> | null | undefined,
  locale: Locale
): SafeResumeDocumentData {
  const combined: Partial<GraduateProfile> & Partial<ExtendedGraduateProfileFields> = {
    ...(profile || {}),
    ...(extended || {}),
  };

  // Never pass private profile data in Step 5D
  const normalized = normalizeProfileForResume(combined, null);

  const transcriptStatus = cleanText(profile?.transcript_status);
  const isLegacyInProgressTranscript =
    transcriptStatus === 'Final-Year Student (In Progress)';
  const isLegacyOfficialTranscript =
    transcriptStatus === 'Official Transcript Available';
  const isLegacyCompletedTranscript =
    isLegacyOfficialTranscript ||
    transcriptStatus === 'Temporary / Provisional Transcript' ||
    transcriptStatus === 'Awaiting Convocation / Senate Approval';

  const expectedGradMonth = cleanText(extended?.expected_graduation_month);
  const primaryGradYear =
    typeof profile?.graduation_year === 'number' && Number.isFinite(profile.graduation_year)
      ? profile.graduation_year
      : null;

  const resolvePrimaryEducationStatus = (): {
    isCurrent: boolean;
    timelineStatus: ResumeEducationTimelineStatus;
  } => {
    const stage = normalized.academic_stage;

    if (stage === 'active_student' || stage === 'final_year_student') {
      if (isLegacyOfficialTranscript) {
        return { isCurrent: false, timelineStatus: 'ambiguous' };
      }
      return { isCurrent: true, timelineStatus: 'current' };
    }

    if (stage === 'fresh_graduate' || stage === 'experienced_alumni') {
      if (isLegacyInProgressTranscript) {
        return { isCurrent: false, timelineStatus: 'ambiguous' };
      }
      return { isCurrent: false, timelineStatus: 'completed' };
    }

    if (stage === 'continuing_studies') {
      if (isLegacyInProgressTranscript) {
        return { isCurrent: true, timelineStatus: 'current' };
      }
      if (expectedGradMonth && !primaryGradYear) {
        return { isCurrent: true, timelineStatus: 'current' };
      }
      if (primaryGradYear && !expectedGradMonth) {
        return { isCurrent: false, timelineStatus: 'completed' };
      }
      if (primaryGradYear && expectedGradMonth) {
        return { isCurrent: false, timelineStatus: 'ambiguous' };
      }
      return { isCurrent: false, timelineStatus: 'ambiguous' };
    }

    // Legacy profile with null/missing academic_stage — conservative resolution
    if (isLegacyInProgressTranscript) {
      return { isCurrent: true, timelineStatus: 'current' };
    }
    if (isLegacyCompletedTranscript) {
      return { isCurrent: false, timelineStatus: 'completed' };
    }
    if (expectedGradMonth && !primaryGradYear) {
      return { isCurrent: true, timelineStatus: 'current' };
    }
    return { isCurrent: false, timelineStatus: 'ambiguous' };
  };

  const primaryEduResolution = resolvePrimaryEducationStatus();
  const isCurrentStudent =
    primaryEduResolution.isCurrent && primaryEduResolution.timelineStatus === 'current';

  // Build factual headline fallback without inventing claims
  const explicitHeadline = cleanText(normalized.headline);
  const qualLabel = profile?.qualification_level
    ? getQualificationLabel(profile.qualification_level, locale)
    : '';
  const progLabel = cleanText(profile?.programme);
  const connector = TRANSLATIONS[locale].wizard.summaryInConnector;
  const factualFallbackHeadline =
    qualLabel && progLabel
      ? `${qualLabel} ${connector} ${progLabel}`
      : progLabel || qualLabel || '';
  const headline = explicitHeadline || factualFallbackHeadline;

  // Deterministic, non-destructive education list
  const education: SafeResumeEducationItem[] = normalized.education
    .map((item, idx) => {
      const isPrimary = item.source === 'primary_legacy';
      const timelineStatus: ResumeEducationTimelineStatus = isPrimary
        ? primaryEduResolution.timelineStatus
        : item.is_current
        ? 'current'
        : 'completed';
      const itemIsCurrent = timelineStatus === 'current';
      const itemExpectedGrad =
        timelineStatus === 'current' || (isPrimary && timelineStatus === 'ambiguous')
          ? cleanText(item.expected_graduation_month) || (isPrimary ? expectedGradMonth : '')
          : '';
      const itemEndMonth = isPrimary
        ? ''
        : cleanText(item.end_month);
      const validCgpa =
        typeof item.cgpa === 'number' && Number.isFinite(item.cgpa) ? item.cgpa : null;
      const validScale =
        typeof item.cgpa_scale === 'number' && Number.isFinite(item.cgpa_scale)
          ? item.cgpa_scale
          : null;
      return {
        item: {
          id: cleanText(item.id) || `edu-${idx}`,
          institution: cleanText(item.institution),
          faculty: cleanText(item.faculty),
          qualification_level: cleanText(item.qualification),
          programme: cleanText(item.programme),
          start_month: cleanText(item.start_month),
          end_month: itemEndMonth,
          expected_graduation_month: itemExpectedGrad,
          graduation_year:
            typeof item.graduation_year === 'number' && Number.isFinite(item.graduation_year)
              ? item.graduation_year
              : null,
          is_current: itemIsCurrent,
          timeline_status: timelineStatus,
          is_primary: isPrimary,
          cgpa: validCgpa,
          cgpa_scale: validScale,
          honours_or_awards: cleanText(item.academic_honours),
          relevant_coursework: cleanStringList(item.relevant_coursework),
          transcript_status: cleanText(item.transcript_status),
        },
        idx,
      };
    })
    .filter(
      ({ item }) =>
        Boolean(item.institution || item.programme || item.qualification_level)
    )
    .sort((a, b) => {
      if (a.item.is_primary !== b.item.is_primary) return a.item.is_primary ? -1 : 1;
      if (a.item.is_current !== b.item.is_current) return a.item.is_current ? -1 : 1;
      const aEnd = Math.max(
        parseYearMonthSortKey(a.item.end_month),
        parseYearMonthSortKey(a.item.expected_graduation_month),
        parseYearSortKey(a.item.graduation_year)
      );
      const bEnd = Math.max(
        parseYearMonthSortKey(b.item.end_month),
        parseYearMonthSortKey(b.item.expected_graduation_month),
        parseYearSortKey(b.item.graduation_year)
      );
      if (aEnd !== bEnd) return bEnd - aEnd;
      const aStart = parseYearMonthSortKey(a.item.start_month);
      const bStart = parseYearMonthSortKey(b.item.start_month);
      if (aStart !== bStart) return bStart - aStart;
      return a.idx - b.idx;
    })
    .map(({ item }) => item);

  // Deterministic, non-destructive work experience list (current first, then reverse-chronological)
  const work_experiences: SafeResumeExperienceItem[] = normalized.work_experiences
    .map((item, idx) => ({
      item: {
        id: cleanText(item.id) || `exp-${idx}`,
        organisation: cleanText(item.organisation),
        role_title: cleanText(item.position),
        experience_type: item.experience_type,
        location: cleanText(item.location),
        start_month: cleanText(item.start_month),
        end_month: cleanText(item.end_month),
        is_current: Boolean(item.is_current),
        summary: cleanText(item.description),
        highlights: cleanStringList(item.highlights),
      },
      idx,
    }))
    .filter(({ item }) => Boolean(item.organisation || item.role_title))
    .sort((a, b) => {
      if (a.item.is_current !== b.item.is_current) return a.item.is_current ? -1 : 1;
      const aEnd = parseYearMonthSortKey(a.item.end_month);
      const bEnd = parseYearMonthSortKey(b.item.end_month);
      if (aEnd !== bEnd) return bEnd - aEnd;
      const aStart = parseYearMonthSortKey(a.item.start_month);
      const bStart = parseYearMonthSortKey(b.item.start_month);
      if (aStart !== bStart) return bStart - aStart;
      return a.idx - b.idx;
    })
    .map(({ item }) => item);

  // Deterministic, non-destructive projects list
  const projects: SafeResumeProjectItem[] = normalized.projects
    .map((item, idx) => {
      const safeUrl = sanitizeResumeExternalUrl(item.url);
      return {
        item: {
          id: cleanText(item.id) || `proj-${idx}`,
          title: cleanText(item.title),
          category: item.category,
          role: cleanText(item.role),
          start_month: cleanText(item.start_month),
          end_month: cleanText(item.end_month),
          is_ongoing: Boolean(item.is_ongoing),
          summary: cleanText(item.description),
          highlights: cleanStringList(item.highlights),
          technologies: cleanStringList(item.technologies),
          url: safeUrl,
          displayUrl: formatResumeDisplayUrl(safeUrl),
        },
        idx,
      };
    })
    .filter(({ item }) => Boolean(item.title))
    .sort((a, b) => {
      if (a.item.is_ongoing !== b.item.is_ongoing) return a.item.is_ongoing ? -1 : 1;
      const aEnd = parseYearMonthSortKey(a.item.end_month);
      const bEnd = parseYearMonthSortKey(b.item.end_month);
      if (aEnd !== bEnd) return bEnd - aEnd;
      const aStart = parseYearMonthSortKey(a.item.start_month);
      const bStart = parseYearMonthSortKey(b.item.start_month);
      if (aStart !== bStart) return bStart - aStart;
      return a.idx - b.idx;
    })
    .map(({ item }) => item);

  // Deterministic, non-destructive activities & awards list
  const activities_awards: SafeResumeActivityItem[] = normalized.activities_awards
    .map((item, idx) => ({
      item: {
        id: cleanText(item.id) || `act-${idx}`,
        title: cleanText(item.title),
        organisation: cleanText(item.organisation),
        role: cleanText(item.role),
        category: item.category,
        start_month: cleanText(item.start_month),
        end_month: cleanText(item.end_month),
        is_ongoing: Boolean(item.is_ongoing),
        summary: cleanText(item.description),
        achievement: cleanText(item.achievement),
      },
      idx,
    }))
    .filter(({ item }) => Boolean(item.title || item.organisation))
    .sort((a, b) => {
      if (a.item.is_ongoing !== b.item.is_ongoing) return a.item.is_ongoing ? -1 : 1;
      const aEnd = parseYearMonthSortKey(a.item.end_month);
      const bEnd = parseYearMonthSortKey(b.item.end_month);
      if (aEnd !== bEnd) return bEnd - aEnd;
      const aStart = parseYearMonthSortKey(a.item.start_month);
      const bStart = parseYearMonthSortKey(b.item.start_month);
      if (aStart !== bStart) return bStart - aStart;
      return a.idx - b.idx;
    })
    .map(({ item }) => item);

  // Deterministic certifications list (explicitly omitting credential_id in Step 5D)
  const certifications: SafeResumeCertificationItem[] = normalized.certifications
    .map((item, idx) => {
      const safeUrl = sanitizeResumeExternalUrl(item.credential_url);
      return {
        item: {
          id: cleanText(item.id) || `cert-${idx}`,
          name: cleanText(item.name),
          issuer: cleanText(item.issuer),
          issue_month: cleanText(item.issue_month),
          expiry_month: cleanText(item.expiry_month),
          credential_url: safeUrl,
          displayUrl: formatResumeDisplayUrl(safeUrl),
        },
        idx,
      };
    })
    .filter(({ item }) => Boolean(item.name))
    .sort((a, b) => {
      const aIssue = parseYearMonthSortKey(a.item.issue_month);
      const bIssue = parseYearMonthSortKey(b.item.issue_month);
      if (aIssue !== bIssue) return bIssue - aIssue;
      return a.idx - b.idx;
    })
    .map(({ item }) => item);

  const skills = {
    technical: cleanStringList(normalized.technical_skills),
    practical: cleanStringList(normalized.practical_skills),
    soft: cleanStringList(normalized.soft_skills),
  };

  const languages = cleanStringList(normalized.languages);
  const links = buildSafeLinks(normalized, locale);
  const full_name = cleanText(normalized.full_name);
  const email = cleanText(normalized.email);
  const phone = cleanText(normalized.phone);
  // Strictly current_location only — NEVER fall back to preferred_location
  const current_location = cleanText(extended?.current_location);
  const career_summary = cleanText(normalized.career_summary);

  const hasAnyProfileContent = Boolean(
    full_name ||
      headline ||
      career_summary ||
      education.length > 0 ||
      work_experiences.length > 0 ||
      projects.length > 0 ||
      activities_awards.length > 0 ||
      certifications.length > 0 ||
      skills.technical.length > 0 ||
      skills.practical.length > 0 ||
      skills.soft.length > 0 ||
      languages.length > 0
  );

  return {
    full_name,
    headline,
    email,
    phone,
    current_location,
    academic_stage: cleanText(normalized.academic_stage),
    is_current_student: isCurrentStudent,
    expected_graduation_month: expectedGradMonth,
    career_summary,
    links,
    education,
    work_experiences,
    projects,
    activities_awards,
    certifications,
    skills,
    languages,
    hasAnyProfileContent,
    references: [],
  };
}

export function hasResumeSectionContent(
  doc: SafeResumeDocumentData,
  section: ResumeSectionId,
  referenceDisplayState: EffectiveReferenceDisplayState = 'upon_request',
  printableReferencesCount = 0
): boolean {
  switch (section) {
    case 'summary':
      return doc.career_summary.length > 0;
    case 'education':
      return doc.education.length > 0;
    case 'experience':
      return doc.work_experiences.length > 0;
    case 'projects':
      return doc.projects.length > 0;
    case 'skills':
      return (
        doc.skills.technical.length > 0 ||
        doc.skills.practical.length > 0 ||
        doc.skills.soft.length > 0
      );
    case 'certifications':
      return doc.certifications.length > 0;
    case 'activities_awards':
      return doc.activities_awards.length > 0;
    case 'languages':
      return doc.languages.length > 0;
    case 'references':
      if (referenceDisplayState === 'hidden') return false;
      if (referenceDisplayState === 'details') {
        return printableReferencesCount > 0;
      }
      return doc.hasAnyProfileContent;
    default:
      return false;
  }
}

export function getVisibleResumeSections(
  doc: SafeResumeDocumentData,
  order: readonly ResumeSectionId[],
  referenceDisplayState: EffectiveReferenceDisplayState = 'upon_request',
  printableReferencesCount = 0,
  sectionVisibility?: Readonly<Record<ResumeSectionId, boolean>>
): ResumeSectionId[] {
  return order.filter(
    (sec) =>
      (!sectionVisibility || sectionVisibility[sec] !== false) &&
      hasResumeSectionContent(doc, sec, referenceDisplayState, printableReferencesCount)
  );
}

// ---------------------------------------------------------------------------
// Step 5E: Strict Printable Reference Projection (Owner-Only, Consent-Gated)
// ---------------------------------------------------------------------------

const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const PHONE_SIMPLE_RE = /^[0-9+\-\s()]{7,30}$/;

function isValidConsentTimestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || !ISO_TIMESTAMP_RE.test(trimmed)) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

export interface PrintableReferencesProjectionResult {
  printable: SafePrintableReferenceItem[];
  excludedCount: number;
}

/**
 * Projects raw private reference records into a strict, explicitly allowlisted
 * printable document model ONLY for entries with:
 * - Actual Boolean `consent_attested === true`
 * - Valid server-generated ISO `consent_attested_at`
 * - Valid required identity (`name`, `position`, `organisation`, `relationship`)
 *   and at least one valid contact detail (`email` or `phone`).
 *
 * Strictly strips `consent_attested`, `consent_attested_at`, owner metadata,
 * and all unknown properties. Never mutates input objects.
 */
export function projectVerifiedPrintableReferences(
  rawRefs: unknown
): PrintableReferencesProjectionResult {
  if (!Array.isArray(rawRefs)) {
    return { printable: [], excludedCount: 0 };
  }

  const printable: SafePrintableReferenceItem[] = [];
  let excludedCount = 0;

  for (let i = 0; i < rawRefs.length; i++) {
    const item = rawRefs[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      excludedCount += 1;
      continue;
    }

    const rec = item as Record<string, unknown>;
    if (rec.consent_attested !== true || !isValidConsentTimestamp(rec.consent_attested_at)) {
      excludedCount += 1;
      continue;
    }

    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const position = typeof rec.position === 'string' ? rec.position.trim() : '';
    const organisation = typeof rec.organisation === 'string' ? rec.organisation.trim() : '';
    const relationship = typeof rec.relationship === 'string' ? rec.relationship.trim() : '';
    const email = typeof rec.email === 'string' ? rec.email.trim() : '';
    const phone = typeof rec.phone === 'string' ? rec.phone.trim() : '';

    if (!name || !position || !organisation || !relationship) {
      excludedCount += 1;
      continue;
    }

    const validEmail = email.length > 0 && isValidEmailAddress(email);
    const validPhone = phone.length > 0 && PHONE_SIMPLE_RE.test(phone);
    if ((email && !validEmail) || (phone && !validPhone) || (!validEmail && !validPhone)) {
      excludedCount += 1;
      continue;
    }

    printable.push({
      id: `printable-ref-${i}`,
      name,
      position,
      organisation,
      relationship,
      email: validEmail ? email : '',
      phone: validPhone ? phone : '',
    });
  }

  return { printable, excludedCount };
}

// ---------------------------------------------------------------------------
// Step 5E Section 28: Strengthened API Envelope Validators
// ---------------------------------------------------------------------------

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isStringOrNullOrAbsent(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isNullableFiniteNumber(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export interface ExtendedProfileApiEnvelopeResult {
  valid: boolean;
  value?: Required<ExtendedGraduateProfileFields> & { updated_at: string };
  error?: string;
}

const ACADEMIC_STAGE_SET = new Set<string>(ACADEMIC_STAGE_VALUES);
const OPPORTUNITY_PREF_SET = new Set<string>(OPPORTUNITY_PREFERENCE_VALUES);
const WORK_EXP_TYPE_SET = new Set<string>(WORK_EXPERIENCE_TYPES);
const PROJECT_CAT_SET = new Set<string>(PROJECT_CATEGORIES);
const ACTIVITY_CAT_SET = new Set<string>(ACTIVITY_AWARD_CATEGORIES);

const REQUIRED_EXTENDED_ARRAY_KEYS = [
  'other_links',
  'additional_education',
  'work_experiences',
  'projects',
  'activities_awards',
  'detailed_certifications',
] as const;

const RECOGNIZED_EXTENDED_KEYS = [
  'academic_stage',
  'opportunity_preference',
  'expected_graduation_month',
  'cgpa',
  'cgpa_scale',
  'headline',
  'current_location',
  'linkedin_url',
  'github_url',
  ...REQUIRED_EXTENDED_ARRAY_KEYS,
] as const;

/**
 * Validates an extended-profile API response object (either `{ extended: {...} }`
 * or the inner extended payload object) strictly before rendering or printing.
 *
 * - Verifies scalar types, nullable fields, enums, and structured array element shapes.
 * - Preserves valid legacy-only profiles with legitimately empty/null extended fields.
 * - Rejects malformed envelopes or corrupt array entries that could crash renderers.
 * - Projects ONLY allowlisted fields so unknown properties never enter the renderer.
 */
export function validateExtendedProfileApiEnvelope(
  raw: unknown,
  options: { requireEnvelope?: boolean } = {}
): ExtendedProfileApiEnvelopeResult {
  if (!isPlainRecord(raw)) {
    return { valid: false, error: 'Extended profile response must be an object.' };
  }

  let rec: Record<string, unknown>;
  if (options.requireEnvelope) {
    if (!isPlainRecord(raw.extended)) {
      return { valid: false, error: 'Missing required extended profile envelope.' };
    }
    rec = raw.extended;
  } else if ('extended' in raw) {
    if (!isPlainRecord(raw.extended)) {
      return { valid: false, error: 'Malformed extended profile envelope.' };
    }
    rec = raw.extended;
  } else {
    rec = raw;
  }

  // Require at least one recognised extended schema field (rejects `{}` or `{ foo: 1 }`)
  const hasRecognized = RECOGNIZED_EXTENDED_KEYS.some((key) => key in rec);
  if (!hasRecognized) {
    return { valid: false, error: 'Extended profile response is missing required fields.' };
  }

  // Validate updated_at when present
  if ('updated_at' in rec && rec.updated_at !== null && typeof rec.updated_at !== 'string') {
    return { valid: false, error: 'Invalid updated_at value in extended profile response.' };
  }

  // Validate nullable enum fields
  if (
    rec.academic_stage !== undefined &&
    rec.academic_stage !== null &&
    (typeof rec.academic_stage !== 'string' || !ACADEMIC_STAGE_SET.has(rec.academic_stage))
  ) {
    return { valid: false, error: 'Invalid academic_stage in extended profile response.' };
  }
  if (
    rec.opportunity_preference !== undefined &&
    rec.opportunity_preference !== null &&
    (typeof rec.opportunity_preference !== 'string' ||
      !OPPORTUNITY_PREF_SET.has(rec.opportunity_preference))
  ) {
    return { valid: false, error: 'Invalid opportunity_preference in extended profile response.' };
  }

  // Validate nullable scalar fields
  if (!isStringOrNullOrAbsent(rec.expected_graduation_month)) {
    return { valid: false, error: 'Invalid expected_graduation_month type.' };
  }
  if (!isNullableFiniteNumber(rec.cgpa) || !isNullableFiniteNumber(rec.cgpa_scale)) {
    return { valid: false, error: 'Invalid CGPA numeric type in extended profile response.' };
  }
  for (const strKey of ['headline', 'current_location', 'linkedin_url', 'github_url'] as const) {
    if (!isStringOrNullOrAbsent(rec[strKey])) {
      return { valid: false, error: `Invalid ${strKey} type in extended profile response.` };
    }
  }

  // Validate structured arrays (when present, must be arrays of valid plain objects with safe nested types)
  for (const arrKey of REQUIRED_EXTENDED_ARRAY_KEYS) {
    if (rec[arrKey] === undefined) continue;
    if (!Array.isArray(rec[arrKey])) {
      return { valid: false, error: `Field ${arrKey} must be an array.` };
    }
  }

  const rawOtherLinks = (rec.other_links as unknown[] | undefined) || [];
  for (const item of rawOtherLinks) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.label) ||
      !isStringOrNullOrAbsent(item.url)
    ) {
      return { valid: false, error: 'Malformed other_links entry in extended profile response.' };
    }
  }

  const rawAddEdu = (rec.additional_education as unknown[] | undefined) || [];
  for (const item of rawAddEdu) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.institution) ||
      !isStringOrNullOrAbsent(item.qualification) ||
      !isStringOrNullOrAbsent(item.programme) ||
      !isStringOrNullOrAbsent(item.start_month) ||
      !isStringOrNullOrAbsent(item.end_month) ||
      (item.is_current !== undefined && typeof item.is_current !== 'boolean') ||
      !isNullableFiniteNumber(item.cgpa) ||
      !isNullableFiniteNumber(item.cgpa_scale) ||
      (item.relevant_coursework !== undefined && !isStringArray(item.relevant_coursework)) ||
      !isStringOrNullOrAbsent(item.academic_honours)
    ) {
      return {
        valid: false,
        error: 'Malformed additional_education entry in extended profile response.',
      };
    }
  }

  const rawWorkExp = (rec.work_experiences as unknown[] | undefined) || [];
  for (const item of rawWorkExp) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.organisation) ||
      !isStringOrNullOrAbsent(item.position) ||
      (item.experience_type !== undefined &&
        (typeof item.experience_type !== 'string' ||
          !WORK_EXP_TYPE_SET.has(item.experience_type))) ||
      !isStringOrNullOrAbsent(item.location) ||
      !isStringOrNullOrAbsent(item.start_month) ||
      !isStringOrNullOrAbsent(item.end_month) ||
      (item.is_current !== undefined && typeof item.is_current !== 'boolean') ||
      !isStringOrNullOrAbsent(item.description) ||
      (item.highlights !== undefined && !isStringArray(item.highlights))
    ) {
      return {
        valid: false,
        error: 'Malformed work_experiences entry in extended profile response.',
      };
    }
  }

  const rawProjects = (rec.projects as unknown[] | undefined) || [];
  for (const item of rawProjects) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.title) ||
      !isStringOrNullOrAbsent(item.role) ||
      (item.category !== undefined &&
        (typeof item.category !== 'string' || !PROJECT_CAT_SET.has(item.category))) ||
      !isStringOrNullOrAbsent(item.start_month) ||
      !isStringOrNullOrAbsent(item.end_month) ||
      (item.is_ongoing !== undefined && typeof item.is_ongoing !== 'boolean') ||
      !isStringOrNullOrAbsent(item.description) ||
      (item.technologies !== undefined && !isStringArray(item.technologies)) ||
      !isStringOrNullOrAbsent(item.url) ||
      (item.highlights !== undefined && !isStringArray(item.highlights))
    ) {
      return { valid: false, error: 'Malformed projects entry in extended profile response.' };
    }
  }

  const rawActivities = (rec.activities_awards as unknown[] | undefined) || [];
  for (const item of rawActivities) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.title) ||
      (item.category !== undefined &&
        (typeof item.category !== 'string' || !ACTIVITY_CAT_SET.has(item.category))) ||
      !isStringOrNullOrAbsent(item.organisation) ||
      !isStringOrNullOrAbsent(item.role) ||
      !isStringOrNullOrAbsent(item.start_month) ||
      !isStringOrNullOrAbsent(item.end_month) ||
      (item.is_ongoing !== undefined && typeof item.is_ongoing !== 'boolean') ||
      !isStringOrNullOrAbsent(item.description) ||
      !isStringOrNullOrAbsent(item.achievement)
    ) {
      return {
        valid: false,
        error: 'Malformed activities_awards entry in extended profile response.',
      };
    }
  }

  const rawCerts = (rec.detailed_certifications as unknown[] | undefined) || [];
  for (const item of rawCerts) {
    if (
      !isPlainRecord(item) ||
      !isStringOrNullOrAbsent(item.id) ||
      !isStringOrNullOrAbsent(item.name) ||
      !isStringOrNullOrAbsent(item.issuer) ||
      !isStringOrNullOrAbsent(item.issue_month) ||
      !isStringOrNullOrAbsent(item.expiry_month) ||
      !isStringOrNullOrAbsent(item.credential_id) ||
      !isStringOrNullOrAbsent(item.credential_url)
    ) {
      return {
        valid: false,
        error: 'Malformed detailed_certifications entry in extended profile response.',
      };
    }
  }

  // Explicitly project ONLY allowlisted fields (zero spreading of raw API objects)
  return {
    valid: true,
    value: {
      academic_stage: (rec.academic_stage ?? null) as AcademicStage | null,
      opportunity_preference: (rec.opportunity_preference ??
        null) as OpportunityPreference | null,
      expected_graduation_month:
        typeof rec.expected_graduation_month === 'string' &&
        rec.expected_graduation_month.trim()
          ? rec.expected_graduation_month.trim()
          : null,
      cgpa: typeof rec.cgpa === 'number' ? rec.cgpa : null,
      cgpa_scale: typeof rec.cgpa_scale === 'number' ? rec.cgpa_scale : null,
      headline: typeof rec.headline === 'string' ? rec.headline : '',
      current_location: typeof rec.current_location === 'string' ? rec.current_location : '',
      linkedin_url: typeof rec.linkedin_url === 'string' ? rec.linkedin_url : '',
      github_url: typeof rec.github_url === 'string' ? rec.github_url : '',
      other_links: (rawOtherLinks as OtherProfessionalLink[]).map(serializeOtherLinkItem),
      additional_education: (rawAddEdu as AdditionalEducationEntry[]).map(
        serializeAdditionalEducationItem
      ),
      work_experiences: (rawWorkExp as WorkExperienceEntry[]).map(serializeWorkExperienceItem),
      projects: (rawProjects as ProjectEntry[]).map(serializeProjectItem),
      activities_awards: (rawActivities as ActivityAwardEntry[]).map(serializeActivityAwardItem),
      detailed_certifications: (rawCerts as DetailedCertificationEntry[]).map(
        serializeDetailedCertificationItem
      ),
      updated_at: typeof rec.updated_at === 'string' ? rec.updated_at : '',
    },
  };
}

export interface ResumePreferencesApiEnvelopeValue {
  preferences: ResumePreferences;
  updated_at: string | null;
  status: StoredResumePreferencesStatus;
  stored_schema_version: number | null;
}

export interface ResumePreferencesApiEnvelopeResult {
  valid: boolean;
  value?: ResumePreferencesApiEnvelopeValue;
  error?: string;
}

const VALID_PREF_STATUSES = new Set<StoredResumePreferencesStatus>([
  'default',
  'saved',
  'future_version',
  'recovered',
]);

const ALLOWED_PREF_ENVELOPE_KEYS = new Set([
  'preferences',
  'updated_at',
  'status',
  'stored_schema_version',
]);
const ALLOWED_REF_ENVELOPE_KEYS = new Set(['references', 'updated_at']);

export function validateResumePreferencesApiEnvelope(
  raw: unknown,
  fallbackLanguage: Locale = 'en'
): ResumePreferencesApiEnvelopeResult {
  if (!isPlainRecord(raw)) {
    return { valid: false, error: 'Resume preferences response must be an object.' };
  }
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_PREF_ENVELOPE_KEYS.has(key)) {
      return { valid: false, error: 'Unexpected property in resume preferences response.' };
    }
  }
  if (!isPlainRecord(raw.preferences)) {
    return { valid: false, error: 'Missing required preferences object in response.' };
  }
  if (raw.updated_at !== null && typeof raw.updated_at !== 'string') {
    return { valid: false, error: 'Invalid updated_at value in preferences response.' };
  }
  if (
    raw.status !== undefined &&
    (typeof raw.status !== 'string' ||
      !VALID_PREF_STATUSES.has(raw.status as StoredResumePreferencesStatus))
  ) {
    return { valid: false, error: 'Invalid status value in resume preferences response.' };
  }

  const check = validateResumePreferences(raw.preferences, {
    strictWrite: false,
    allowFutureVersionRead: true,
  });
  if (!check.valid || !check.value) {
    return {
      valid: false,
      error: check.error || 'Malformed resume preferences received from server.',
    };
  }

  const inspected = inspectStoredResumePreferences(check.value, fallbackLanguage);
  const rawStatus: StoredResumePreferencesStatus =
    typeof raw.status === 'string'
      ? (raw.status as StoredResumePreferencesStatus)
      : raw.updated_at
      ? 'saved'
      : 'default';

  const storedSchemaVersion =
    typeof raw.stored_schema_version === 'number' && Number.isInteger(raw.stored_schema_version)
      ? raw.stored_schema_version
      : inspected.storedSchemaVersion;

  return {
    valid: true,
    value: {
      preferences: inspected.preferences,
      updated_at: raw.updated_at,
      status: rawStatus,
      stored_schema_version: storedSchemaVersion,
    },
  };
}

export interface ReferencesApiEnvelopeResult {
  valid: boolean;
  value?: {
    references: ProfessionalReferenceEntry[];
    updated_at: string | null;
  };
  error?: string;
}

export function validateReferencesApiEnvelope(raw: unknown): ReferencesApiEnvelopeResult {
  if (!isPlainRecord(raw)) {
    return { valid: false, error: 'Professional references response must be an object.' };
  }
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_REF_ENVELOPE_KEYS.has(key)) {
      return { valid: false, error: 'Unexpected property in professional references response.' };
    }
  }
  if (!Array.isArray(raw.references)) {
    return { valid: false, error: 'Missing required references array in response.' };
  }
  if (raw.updated_at !== null && typeof raw.updated_at !== 'string') {
    return { valid: false, error: 'Invalid updated_at value in references response.' };
  }

  const references: ProfessionalReferenceEntry[] = [];
  for (const item of raw.references) {
    if (
      !isPlainRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.position !== 'string' ||
      typeof item.organisation !== 'string' ||
      typeof item.relationship !== 'string' ||
      !isStringOrNullOrAbsent(item.email) ||
      !isStringOrNullOrAbsent(item.phone) ||
      typeof item.consent_attested !== 'boolean' ||
      !isStringOrNullOrAbsent(item.consent_attested_at)
    ) {
      return { valid: false, error: 'Malformed reference record in server response.' };
    }
    references.push(serializeProfessionalReferenceItem(item as unknown as ProfessionalReferenceEntry));
  }

  return {
    valid: true,
    value: {
      references,
      updated_at: raw.updated_at,
    },
  };
}

// ---------------------------------------------------------------------------
// Step 5E: Save Lifecycle Reconciliation (Preserves Newer Edits During Save)
// ---------------------------------------------------------------------------

export interface ResumePreferenceSaveReconciliation {
  nextBaseline: ResumePreferences;
  nextDraft: ResumePreferences;
  hasNewerUnsavedEdits: boolean;
}

/**
 * Reconciles a completed asynchronous preference save against the latest live draft.
 * - Always updates the persisted baseline to the canonical server response.
 * - If the user made newer edits while the save was in flight (`currentDraft` differs
 *   from `submitted`), preserves `currentDraft` and reports `hasNewerUnsavedEdits: true`
 *   so Save & Continue NEVER discards newer unsaved changes or claims a false saved state.
 */
export function reconcileResumePreferenceSave(
  submitted: ResumePreferences,
  currentDraft: ResumePreferences,
  serverCanonical: ResumePreferences
): ResumePreferenceSaveReconciliation {
  const editedDuringSave = !areResumePreferencesEqual(submitted, currentDraft);
  if (editedDuringSave) {
    return {
      nextBaseline: serverCanonical,
      nextDraft: currentDraft,
      hasNewerUnsavedEdits: !areResumePreferencesEqual(currentDraft, serverCanonical),
    };
  }
  return {
    nextBaseline: serverCanonical,
    nextDraft: serverCanonical,
    hasNewerUnsavedEdits: false,
  };
}
