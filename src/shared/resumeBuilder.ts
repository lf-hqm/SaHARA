import type { GraduateProfile } from './types.ts';
import {
  ACTIVITY_AWARD_CATEGORY_LABELS,
  PROJECT_CATEGORY_LABELS,
  RESUME_TEMPLATE_IDS,
  WORK_EXPERIENCE_TYPE_LABELS,
  type ActivityAwardCategory,
  type ExtendedGraduateProfileFields,
  type ProjectCategory,
  type ResumeSectionId,
  type ResumeTemplateId,
  type WorkExperienceType,
} from './profileContracts.ts';
import {
  normalizeProfileForResume,
  type NormalizedResumeDocumentData,
} from './profileFoundation.ts';
import { validatePortfolioUrl } from './logic.ts';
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
 * Single source of truth for the eight Step 5D resume templates.
 * Order and IDs match RESUME_TEMPLATE_IDS from src/shared/profileContracts.ts.
 */
export const RESUME_TEMPLATE_METADATA: readonly ResumeTemplateMetadata[] = [
  {
    id: 'ats_friendly',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'experience',
      'education',
      'projects',
      'skills',
      'certifications',
      'activities_awards',
      'languages',
      'references',
    ],
    primaryColor: '#111827',
    accentColor: '#1F2937',
    fontClass: 'sans',
  },
  {
    id: 'classic',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'education',
      'experience',
      'skills',
      'projects',
      'certifications',
      'activities_awards',
      'languages',
      'references',
    ],
    primaryColor: '#0D2942',
    accentColor: '#334155',
    fontClass: 'serif',
  },
  {
    id: 'modern',
    layout: 'two_column',
    atsSafe: false,
    defaultSectionOrder: [
      'summary',
      'experience',
      'education',
      'projects',
      'activities_awards',
      'skills',
      'certifications',
      'languages',
      'references',
    ],
    sidebarSections: ['skills', 'languages', 'certifications'],
    primaryColor: '#0D2942',
    accentColor: '#008278',
    fontClass: 'sans',
  },
  {
    id: 'professional',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'experience',
      'education',
      'skills',
      'certifications',
      'projects',
      'activities_awards',
      'languages',
      'references',
    ],
    primaryColor: '#0D2942',
    accentColor: '#008278',
    fontClass: 'sans',
  },
  {
    id: 'executive',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'experience',
      'activities_awards',
      'skills',
      'education',
      'certifications',
      'projects',
      'languages',
      'references',
    ],
    primaryColor: '#0F172A',
    accentColor: '#1E3A5F',
    fontClass: 'serif',
  },
  {
    id: 'creative',
    layout: 'two_column',
    atsSafe: false,
    defaultSectionOrder: [
      'summary',
      'projects',
      'experience',
      'education',
      'activities_awards',
      'skills',
      'certifications',
      'languages',
      'references',
    ],
    sidebarSections: ['skills', 'languages', 'certifications'],
    primaryColor: '#0D2942',
    accentColor: '#008278',
    fontClass: 'sans',
  },
  {
    id: 'fresh_graduate',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'education',
      'experience',
      'projects',
      'skills',
      'activities_awards',
      'certifications',
      'languages',
      'references',
    ],
    primaryColor: '#0D2942',
    accentColor: '#008278',
    fontClass: 'sans',
  },
  {
    id: 'stem_technical',
    layout: 'single_column',
    atsSafe: true,
    defaultSectionOrder: [
      'summary',
      'skills',
      'projects',
      'experience',
      'education',
      'certifications',
      'activities_awards',
      'languages',
      'references',
    ],
    primaryColor: '#0D2942',
    accentColor: '#006B63',
    fontClass: 'technical',
  },
] as const;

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
  section: ResumeSectionId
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
      return doc.hasAnyProfileContent;
    default:
      return false;
  }
}

export function getVisibleResumeSections(
  doc: SafeResumeDocumentData,
  order: readonly ResumeSectionId[]
): ResumeSectionId[] {
  return order.filter((sec) => hasResumeSectionContent(doc, sec));
}
