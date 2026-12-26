import {
  RESUME_SECTION_IDS,
  type ResumeColorTheme,
  type ResumeFontPreset,
  type ResumeLanguage,
  type ResumePageSize,
  type ResumePreferences,
  type ResumeSectionId,
  type ResumeSpacingPreset,
  type ResumeTemplateId,
} from './profileContracts.ts';
import {
  getVisibleResumeSections,
  sanitizeResumeExternalUrl,
  type EffectiveReferenceDisplayState,
  type SafePrintableReferenceItem,
  type SafeResumeDocumentData,
} from './resumeBuilder.ts';
import {
  planResumeLayoutSections,
  RESUME_COLOR_THEME_TOKENS,
  resolveEffectiveResumePreferences,
  type PlannedResumeLayout,
  type ResumeColorThemeTokens,
} from './resumeTemplateDefaults.ts';

/**
 * SaHARA — Step 5G Shared Pure PDF Document Model, Eligibility Guards,
 * Filename Sanitisation, Unicode Analysis, and Async Snapshot Invalidation.
 *
 * Intentionally imports ZERO browser/DOM or `@react-pdf/renderer` modules so
 * it stays fast, tree-shakeable, and directly testable under `node:test`.
 */

// ---------------------------------------------------------------------------
// 1. Exact PDF Paper Dimensions (PDF Points: 1 pt = 1/72 in)
// ---------------------------------------------------------------------------

export interface ResumePdfPageDimensions {
  id: ResumePageSize;
  widthPt: number;
  heightPt: number;
}

export const RESUME_PDF_PAGE_DIMENSIONS: Readonly<
  Record<ResumePageSize, ResumePdfPageDimensions>
> = {
  A4: {
    id: 'A4',
    widthPt: 595.28,
    heightPt: 841.89,
  },
  Letter: {
    id: 'Letter',
    widthPt: 612,
    heightPt: 792,
  },
} as const;

export function getResumePdfPageDimensions(
  pageSize: ResumePageSize
): ResumePdfPageDimensions {
  return RESUME_PDF_PAGE_DIMENSIONS[pageSize] || RESUME_PDF_PAGE_DIMENSIONS.A4;
}

// ---------------------------------------------------------------------------
// 2. PDF Spacing Design Tokens (compact | standard | relaxed)
// ---------------------------------------------------------------------------

export interface ResumePdfSpacingTokens {
  id: ResumeSpacingPreset;
  pagePadTop: number;
  pagePadBottom: number;
  pagePadX: number;
  sectionGap: number;
  entryGap: number;
  paraGap: number;
  bulletGap: number;
  headingMb: number;
  lineHeight: number;
  bodyFontSize: number;
  metaFontSize: number;
}

export const RESUME_PDF_SPACING_TOKENS: Readonly<
  Record<ResumeSpacingPreset, ResumePdfSpacingTokens>
> = {
  compact: {
    id: 'compact',
    pagePadTop: 26,
    pagePadBottom: 26,
    pagePadX: 32,
    sectionGap: 10,
    entryGap: 6,
    paraGap: 3,
    bulletGap: 1.8,
    headingMb: 4,
    lineHeight: 1.34,
    bodyFontSize: 9.0,
    metaFontSize: 8.2,
  },
  standard: {
    id: 'standard',
    pagePadTop: 34,
    pagePadBottom: 34,
    pagePadX: 38,
    sectionGap: 14,
    entryGap: 8.5,
    paraGap: 4,
    bulletGap: 2.5,
    headingMb: 6,
    lineHeight: 1.42,
    bodyFontSize: 9.5,
    metaFontSize: 8.6,
  },
  relaxed: {
    id: 'relaxed',
    pagePadTop: 40,
    pagePadBottom: 40,
    pagePadX: 44,
    sectionGap: 19,
    entryGap: 11.5,
    paraGap: 5.5,
    bulletGap: 3.5,
    headingMb: 8,
    lineHeight: 1.52,
    bodyFontSize: 10.0,
    metaFontSize: 9.0,
  },
} as const;

// ---------------------------------------------------------------------------
// 3. Open-Source Local PDF Font Family Mapping (All 5 Approved Presets)
// ---------------------------------------------------------------------------

export type ResumePdfFontFamilyId =
  | 'NotoSans'
  | 'NotoSerif'
  | 'LiberationSans'
  | 'LiberationSerif'
  | 'JetBrainsMono'
  | 'UnifontFallback';

export interface ResumePdfFontSpec {
  preset: ResumeFontPreset;
  bodyFamily: ResumePdfFontFamilyId;
  headingFamily: ResumePdfFontFamilyId;
  monoFamily: ResumePdfFontFamilyId;
}

export const RESUME_PDF_FONT_MAP: Readonly<Record<ResumeFontPreset, ResumePdfFontSpec>> = {
  inter_clean: {
    preset: 'inter_clean',
    bodyFamily: 'NotoSans',
    headingFamily: 'NotoSans',
    monoFamily: 'JetBrainsMono',
  },
  source_serif: {
    preset: 'source_serif',
    bodyFamily: 'NotoSerif',
    headingFamily: 'NotoSerif',
    monoFamily: 'JetBrainsMono',
  },
  ibm_plex: {
    preset: 'ibm_plex',
    bodyFamily: 'NotoSans',
    headingFamily: 'NotoSans',
    monoFamily: 'JetBrainsMono',
  },
  georgia_classic: {
    preset: 'georgia_classic',
    bodyFamily: 'LiberationSerif',
    headingFamily: 'LiberationSerif',
    monoFamily: 'JetBrainsMono',
  },
  system_sans: {
    preset: 'system_sans',
    bodyFamily: 'LiberationSans',
    headingFamily: 'LiberationSans',
    monoFamily: 'JetBrainsMono',
  },
} as const;

export function getResumePdfFontSpec(preset: ResumeFontPreset): ResumePdfFontSpec {
  return RESUME_PDF_FONT_MAP[preset] || RESUME_PDF_FONT_MAP.inter_clean;
}

// ---------------------------------------------------------------------------
// 4. Shared Complete-Document Eligibility Guard (Print & Direct PDF)
// ---------------------------------------------------------------------------

export type ExportBlockReason =
  | 'extended_loading'
  | 'extended_error'
  | 'preferences_loading'
  | 'preferences_error'
  | 'references_loading'
  | 'references_error'
  | 'empty_profile'
  | 'session_invalid';

export interface ResumeExportEligibilityInput {
  extStatus: 'loading' | 'ready' | 'error';
  prefLoadState: 'loading' | 'default' | 'saved' | 'future_version' | 'recovered' | 'error';
  isRefLoading: boolean;
  isRefError: boolean;
  hasAnyProfileContent: boolean;
  hasValidSession?: boolean;
}

export interface ResumeExportEligibilityResult {
  /** True when complete profile + required reference data are ready for native print. */
  isCompleteForPrint: boolean;
  /** True when native browser printing is enabled. */
  canPrint: boolean;
  /** True when direct PDF download is enabled (also requires preferences not loading/errored). */
  canDownloadPdf: boolean;
  /** Specific reason why direct PDF download is currently blocked, or null when eligible. */
  pdfBlockReason: ExportBlockReason | null;
}

/**
 * Single source of truth for complete-document export eligibility across both
 * native browser Print and direct Download PDF.
 *
 * Never allows direct PDF export on partial/failed extended profiles, failed/loading
 * required private references, invalid sessions, empty profiles, or failed/loading
 * preference retrieval (preventing fallback defaults from silently posing as saved design).
 */
export function evaluateResumeExportEligibility(
  input: ResumeExportEligibilityInput
): ResumeExportEligibilityResult {
  const sessionValid = input.hasValidSession !== false;
  const isCompleteForPrint =
    sessionValid &&
    input.extStatus === 'ready' &&
    !input.isRefLoading &&
    !input.isRefError;

  const canPrint = isCompleteForPrint && input.hasAnyProfileContent;

  let pdfBlockReason: ExportBlockReason | null = null;
  if (!sessionValid) {
    pdfBlockReason = 'session_invalid';
  } else if (input.extStatus === 'loading') {
    pdfBlockReason = 'extended_loading';
  } else if (input.extStatus === 'error') {
    pdfBlockReason = 'extended_error';
  } else if (input.prefLoadState === 'loading') {
    pdfBlockReason = 'preferences_loading';
  } else if (input.prefLoadState === 'error') {
    pdfBlockReason = 'preferences_error';
  } else if (input.isRefLoading) {
    pdfBlockReason = 'references_loading';
  } else if (input.isRefError) {
    pdfBlockReason = 'references_error';
  } else if (!input.hasAnyProfileContent) {
    pdfBlockReason = 'empty_profile';
  }

  return {
    isCompleteForPrint,
    canPrint,
    canDownloadPdf: pdfBlockReason === null,
    pdfBlockReason,
  };
}

// ---------------------------------------------------------------------------
// 5. Professional, Safe Filename Sanitisation (Section 27)
// ---------------------------------------------------------------------------

const RESERVED_WINDOWS_BASENAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

const MAX_CANDIDATE_FILENAME_STEM_LENGTH = 56;

/**
 * Builds a clean, cross-platform safe PDF filename from the candidate's saved name
 * and effective resume document language.
 *
 * Examples:
 * - "Nur Aisyah" + 'en'  -> "Nur_Aisyah_Resume.pdf"
 * - "Nur Aisyah" + 'bm'  -> "Nur_Aisyah_Resume_BM.pdf"
 * - ""           + 'en'  -> "SaHARA_Resume.pdf"
 * - ""           + 'bm'  -> "SaHARA_Resume_BM.pdf"
 */
export function buildSafeResumePdfFilename(
  candidateName: unknown,
  language: ResumeLanguage = 'en'
): string {
  const suffix = language === 'bm' ? '_Resume_BM.pdf' : '_Resume.pdf';
  const fallback = language === 'bm' ? 'SaHARA_Resume_BM.pdf' : 'SaHARA_Resume.pdf';

  if (typeof candidateName !== 'string') {
    return fallback;
  }

  let stem = candidateName.normalize('NFC');

  // Remove control characters (C0, DEL, C1) and zero-width/bidi override controls
  stem = stem.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ');

  // Repeatedly strip trailing .pdf extensions (case-insensitive)
  while (/\.pdf\s*$/i.test(stem)) {
    stem = stem.replace(/\.pdf\s*$/i, '');
  }

  // Strip path traversal patterns and unsafe filesystem characters
  stem = stem.replace(/\.\.+/g, ' ');
  stem = stem.replace(/[\/\\<>:"|?*]/g, ' ');

  // Keep only Unicode letters, numbers, spaces, hyphens, and underscores
  stem = stem.replace(/[^\p{L}\p{N}\s_-]/gu, ' ');

  // Collapse whitespace and underscores into single underscores
  stem = stem
    .trim()
    .replace(/[\s_]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

  // Enforce safe length ceiling without splitting surrogate pairs
  if (stem.length > MAX_CANDIDATE_FILENAME_STEM_LENGTH) {
    stem = Array.from(stem)
      .slice(0, MAX_CANDIDATE_FILENAME_STEM_LENGTH)
      .join('')
      .replace(/[_-]+$/g, '');
  }

  if (!stem || RESERVED_WINDOWS_BASENAMES.has(stem.toLowerCase())) {
    return fallback;
  }

  // Avoid doubling "_Resume" if candidate stem already ends with "_Resume"
  if (/_resume$/i.test(stem)) {
    stem = stem.replace(/_resume$/i, '').replace(/[_-]+$/g, '');
    if (!stem || RESERVED_WINDOWS_BASENAMES.has(stem.toLowerCase())) {
      return fallback;
    }
  }

  return `${stem}${suffix}`;
}

// ---------------------------------------------------------------------------
// 6. Minimal, Privacy-Safe PDF Metadata (Section 28)
// ---------------------------------------------------------------------------

export interface SafeResumePdfMetadata {
  title: string;
  author?: string;
  subject: string;
  creator: string;
  producer: string;
}

export function buildSafeResumePdfMetadata(
  candidateName: string,
  language: ResumeLanguage
): SafeResumePdfMetadata {
  const cleanName = candidateName
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const docWord = language === 'bm' ? 'Resume' : 'Résumé';
  const subject = language === 'bm' ? 'Resume profesional' : 'Professional résumé';

  return {
    title: cleanName ? `${cleanName} — ${docWord}` : `SaHARA — ${docWord}`,
    ...(cleanName ? { author: cleanName } : {}),
    subject,
    creator: 'SaHARA',
    producer: 'SaHARA',
  };
}

// ---------------------------------------------------------------------------
// 7. Unicode Coverage Analysis & Safe Hyphenation / Wrapping (Section 13 & 17)
// ---------------------------------------------------------------------------

export interface ResumePdfUnicodeAnalysis {
  /** True when CJK or other non-Latin BMP characters require loading local Unifont fallback. */
  needsUnicodeFallback: boolean;
  /** Distinct characters outside the embedded BMP font coverage (e.g., SMP emoji > U+FFFF). */
  unsupportedCharacters: string[];
}

// Common typographic punctuation already present in NotoSans / NotoSerif / Liberation
const COMMON_TYPOGRAPHIC_CODEPOINTS = new Set<number>([
  0x2013, // – en dash
  0x2014, // — em dash
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // • bullet
  0x2026, // … ellipsis
  0x20ac, // €
  0x2122, // ™
]);

function collectDocumentTextStrings(
  data: SafeResumeDocumentData,
  references: readonly SafePdfReferenceItem[]
): string[] {
  const strings: string[] = [
    data.full_name,
    data.headline,
    data.email,
    data.phone,
    data.current_location,
    data.career_summary,
    ...data.languages,
    ...data.skills.technical,
    ...data.skills.practical,
    ...data.skills.soft,
  ];

  for (const link of data.links) {
    strings.push(link.label, link.displayUrl);
  }
  for (const edu of data.education) {
    strings.push(
      edu.institution,
      edu.faculty,
      edu.qualification_level,
      edu.programme,
      edu.honours_or_awards,
      ...edu.relevant_coursework
    );
  }
  for (const exp of data.work_experiences) {
    strings.push(exp.organisation, exp.role_title, exp.location, exp.summary, ...exp.highlights);
  }
  for (const proj of data.projects) {
    strings.push(
      proj.title,
      proj.role,
      proj.summary,
      proj.displayUrl,
      ...proj.highlights,
      ...proj.technologies
    );
  }
  for (const act of data.activities_awards) {
    strings.push(act.title, act.organisation, act.role, act.summary, act.achievement);
  }
  for (const cert of data.certifications) {
    strings.push(cert.name, cert.issuer, cert.displayUrl);
  }
  for (const ref of references) {
    strings.push(ref.name, ref.position, ref.organisation, ref.relationship, ref.email, ref.phone);
  }

  return strings;
}

/**
 * Returns true when a BMP code point belongs to a script/block verified to have glyph
 * coverage in our bundled local fonts (`Noto Sans`, `Noto Serif`, `Liberation`, `JetBrains Mono`,
 * and `unifont.otf` v15.0.01) AND does not depend on complex RTL/Indic/SE-Asian shaping that
 * `@react-pdf/renderer` cannot guarantee cleanly.
 *
 * Explicitly excludes:
 * - Non-BMP supplementary planes (`> U+FFFF`, e.g. emoji, Plane 2 CJK)
 * - Surrogates (`U+D800–U+DFFF`)
 * - Private Use Area (`U+E000–U+F8FF`, verified 0 glyphs in `unifont.otf`)
 * - Noncharacters & replacement (`U+FDD0–U+FDEF`, `U+FFFD–U+FFFF`)
 * - Right-to-left & complex-shaping scripts (Hebrew, Arabic/Syriac/Thaana, Indic scripts,
 *   Thai/Lao/Tibetan/Myanmar/Khmer, uncomposed combining marks)
 */
function isVerifiedSupportedPdfCodePoint(cp: number): boolean {
  // Basic Latin, Latin-1 Supplement, Latin Extended-A/B
  if (cp >= 0x0020 && cp <= 0x024f) return true;
  // Spacing Modifier Letters
  if (cp >= 0x02b0 && cp <= 0x02ff) return true;
  // Greek, Coptic, Cyrillic
  if (cp >= 0x0370 && cp <= 0x04ff) return true;
  // General Punctuation, Superscripts/Subscripts, Currency, Letterlike, Number Forms,
  // Arrows, Mathematical Operators, Misc Technical, Box Drawing, Geometric Shapes, Dingbats
  if (cp >= 0x2000 && cp <= 0x27bf) return true;
  // CJK Radicals, Ideographic Description, CJK Symbols & Punctuation, Hiragana, Katakana,
  // Bopomofo, Hangul Compatibility Jamo, CJK Enclosed/Compatibility
  if (cp >= 0x2e80 && cp <= 0x33ff) return true;
  // CJK Unified Ideographs Extension A
  if (cp >= 0x3400 && cp <= 0x4dbf) return true;
  // CJK Unified Ideographs (e.g. 沙巴大学)
  if (cp >= 0x4e00 && cp <= 0x9fff) return true;
  // Hangul Syllables
  if (cp >= 0xac00 && cp <= 0xd7a3) return true;
  // CJK Compatibility Ideographs
  if (cp >= 0xf900 && cp <= 0xfaff) return true;
  // Halfwidth & Fullwidth Forms
  if (cp >= 0xff00 && cp <= 0xffef) return true;
  return false;
}

/**
 * Inspects all printable text in the projected resume to determine:
 * 1. Whether the local open-source BMP Unicode/CJK fallback font (`unifont.otf`) is needed
 *    (e.g., for Chinese institution names like 沙巴大学 or specialised mathematical symbols).
 * 2. Whether any unsupported characters exist (non-BMP emoji/symbols, PUA, noncharacters,
 *    or complex-shaping/RTL scripts that `@react-pdf/renderer` cannot reliably shape), so
 *    direct PDF export fails cleanly with a clear recommendation to use Print Résumé
 *    instead of silently emitting tofu boxes or corrupted text.
 */
export function analyzeResumeUnicodeNeeds(
  data: SafeResumeDocumentData,
  references: readonly SafePdfReferenceItem[] = []
): ResumePdfUnicodeAnalysis {
  let needsUnicodeFallback = false;
  const unsupportedSet = new Set<string>();

  const strings = collectDocumentTextStrings(data, references);
  for (const rawText of strings) {
    if (!rawText) continue;
    // Normalize canonically so precomposable Latin accents (e + U+0301 -> é) are recognized cleanly
    const text = rawText.normalize('NFC');
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === undefined) continue;
      // Ignore ASCII whitespace/controls
      if (cp <= 0x0020) continue;
      // Reject non-BMP, surrogates, PUA, noncharacters, replacement char, and unverified/complex scripts
      if (cp > 0xffff || !isVerifiedSupportedPdfCodePoint(cp)) {
        unsupportedSet.add(ch);
        continue;
      }
      // Characters beyond Latin Extended-B and common typographic punctuation need BMP fallback
      if (cp > 0x024f && !COMMON_TYPOGRAPHIC_CODEPOINTS.has(cp)) {
        needsUnicodeFallback = true;
      }
    }
  }

  return {
    needsUnicodeFallback,
    unsupportedCharacters: Array.from(unsupportedSet),
  };
}

const CJK_OR_FULLWIDTH_RE = /[\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

/**
 * Custom hyphenation callback for `@react-pdf/renderer`:
 * - Preserves technical tokens (`C++`, `C#`, `.NET`, `Node.js`, `MATLAB`, `AutoCAD`) intact.
 * - Splits CJK runs per character so Chinese organisation/university names wrap cleanly.
 * - Splits very long URLs or unbroken strings (> 32 chars) at safe delimiter boundaries
 *   (`/`, `?`, `&`, `-`, `_`, `.`) or fixed segments so long links never overflow page width.
 */
export function resumePdfHyphenationCallback(word: string): string[] {
  if (!word) return [''];

  // Split CJK/fullwidth words cleanly into wrap-friendly runs
  if (CJK_OR_FULLWIDTH_RE.test(word)) {
    const tokens: string[] = [];
    let buffer = '';
    for (const ch of word) {
      if (CJK_OR_FULLWIDTH_RE.test(ch)) {
        if (buffer) {
          tokens.push(buffer);
          buffer = '';
        }
        tokens.push(ch);
      } else {
        buffer += ch;
      }
    }
    if (buffer) tokens.push(buffer);
    return tokens.length > 0 ? tokens : [word];
  }

  // Keep normal English, Malay, and technical terms intact
  if (word.length <= 30) {
    return [word];
  }

  // Break long URLs / paths cleanly at natural delimiters
  const parts = word.split(/(?<=[\/?&._-])/);
  const out: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.length <= 26) {
      out.push(part);
    } else {
      const chars = Array.from(part);
      for (let i = 0; i < chars.length; i += 24) {
        out.push(chars.slice(i, i + 24).join(''));
      }
    }
  }
  return out.length > 0 ? out : [word];
}

// ---------------------------------------------------------------------------
// 8. Explicit, Privacy-Safe PDF Document Model Projection (Section 8)
// ---------------------------------------------------------------------------

/**
 * Strictly allowlisted printable referee entry for the PDF renderer.
 * Intentionally omits internal `id`, `consent_attested`, `consent_attested_at`,
 * `user_id`, and any unknown properties.
 */
export interface SafePdfReferenceItem {
  name: string;
  position: string;
  organisation: string;
  relationship: string;
  email: string;
  phone: string;
}

export interface ResumePdfDocumentModel {
  templateId: ResumeTemplateId;
  effectivePrefs: ResumePreferences;
  docLanguage: ResumeLanguage;
  pageDimensions: ResumePdfPageDimensions;
  theme: ResumeColorThemeTokens;
  fontSpec: ResumePdfFontSpec;
  spacing: ResumePdfSpacingTokens;
  layoutPlan: PlannedResumeLayout;
  visibleSections: ResumeSectionId[];
  data: SafeResumeDocumentData;
  referenceDisplayState: EffectiveReferenceDisplayState;
  printableReferences: SafePdfReferenceItem[];
  showBranding: boolean;
  filename: string;
  metadata: SafeResumePdfMetadata;
  unicode: ResumePdfUnicodeAnalysis;
}

function projectSafePdfDocumentData(data: SafeResumeDocumentData): SafeResumeDocumentData {
  // Explicitly clone and re-verify every link URL at the PDF boundary (defense-in-depth)
  const safeLinks = data.links
    .map((link) => {
      const safeUrl = sanitizeResumeExternalUrl(link.url);
      if (!safeUrl) return null;
      return {
        label: link.label,
        url: safeUrl,
        displayUrl: link.displayUrl,
        kind: link.kind,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    full_name: data.full_name,
    headline: data.headline,
    email: data.email,
    phone: data.phone,
    current_location: data.current_location,
    academic_stage: data.academic_stage,
    is_current_student: Boolean(data.is_current_student),
    expected_graduation_month: data.expected_graduation_month,
    career_summary: data.career_summary,
    links: safeLinks,
    education: data.education.map((edu) => ({
      id: edu.id,
      institution: edu.institution,
      faculty: edu.faculty,
      qualification_level: edu.qualification_level,
      programme: edu.programme,
      start_month: edu.start_month,
      end_month: edu.end_month,
      expected_graduation_month: edu.expected_graduation_month,
      graduation_year: edu.graduation_year,
      is_current: Boolean(edu.is_current),
      timeline_status: edu.timeline_status,
      is_primary: Boolean(edu.is_primary),
      cgpa: edu.cgpa,
      cgpa_scale: edu.cgpa_scale,
      honours_or_awards: edu.honours_or_awards,
      relevant_coursework: [...edu.relevant_coursework],
      transcript_status: edu.transcript_status,
    })),
    work_experiences: data.work_experiences.map((exp) => ({
      id: exp.id,
      organisation: exp.organisation,
      role_title: exp.role_title,
      experience_type: exp.experience_type,
      location: exp.location,
      start_month: exp.start_month,
      end_month: exp.end_month,
      is_current: Boolean(exp.is_current),
      summary: exp.summary,
      highlights: [...exp.highlights],
    })),
    projects: data.projects.map((proj) => {
      const safeUrl = sanitizeResumeExternalUrl(proj.url);
      return {
        id: proj.id,
        title: proj.title,
        category: proj.category,
        role: proj.role,
        start_month: proj.start_month,
        end_month: proj.end_month,
        is_ongoing: Boolean(proj.is_ongoing),
        summary: proj.summary,
        highlights: [...proj.highlights],
        technologies: [...proj.technologies],
        url: safeUrl,
        displayUrl: safeUrl ? proj.displayUrl : '',
      };
    }),
    activities_awards: data.activities_awards.map((act) => ({
      id: act.id,
      title: act.title,
      organisation: act.organisation,
      role: act.role,
      category: act.category,
      start_month: act.start_month,
      end_month: act.end_month,
      is_ongoing: Boolean(act.is_ongoing),
      summary: act.summary,
      achievement: act.achievement,
    })),
    certifications: data.certifications.map((cert) => {
      const safeUrl = sanitizeResumeExternalUrl(cert.credential_url);
      return {
        id: cert.id,
        name: cert.name,
        issuer: cert.issuer,
        issue_month: cert.issue_month,
        expiry_month: cert.expiry_month,
        credential_url: safeUrl,
        displayUrl: safeUrl ? cert.displayUrl : '',
      };
    }),
    skills: {
      technical: [...data.skills.technical],
      practical: [...data.skills.practical],
      soft: [...data.skills.soft],
    },
    languages: [...data.languages],
    hasAnyProfileContent: Boolean(data.hasAnyProfileContent),
    references: [],
  };
}

/**
 * Prepares a strictly validated, immutable, privacy-safe PDF rendering model.
 *
 * Defense-in-depth invariants enforced at the PDF boundary:
 * - Always re-applies `resolveEffectiveResumePreferences` (ATS-Friendly forcibly
 *   clamped to single_column, charcoal_mono, show_sahara_branding: false, show_photo: false).
 * - Never includes private references unless `referenceDisplayState === 'details'`
 *   AND `effective.section_visibility.references === true` AND `effective.reference_display_mode === 'show_details'`.
 * - Strips internal IDs and consent metadata from printable references.
 * - Never mutates input profile data or preferences.
 */
export function prepareResumePdfDocumentModel(params: {
  data: SafeResumeDocumentData;
  preferences: ResumePreferences;
  referenceDisplayState: EffectiveReferenceDisplayState;
  printableReferences?: readonly SafePrintableReferenceItem[];
}): ResumePdfDocumentModel {
  const { effective } = resolveEffectiveResumePreferences(params.preferences);
  const safeData = projectSafePdfDocumentData(params.data);

  // Enforce strict reference display state consistency at the PDF boundary
  let safeRefState: EffectiveReferenceDisplayState = 'upon_request';
  if (
    !effective.section_visibility.references ||
    effective.reference_display_mode === 'hidden' ||
    params.referenceDisplayState === 'hidden'
  ) {
    safeRefState = 'hidden';
  } else if (
    effective.reference_display_mode === 'show_details' &&
    params.referenceDisplayState === 'details' &&
    Array.isArray(params.printableReferences) &&
    params.printableReferences.length > 0
  ) {
    safeRefState = 'details';
  }

  // Strictly project allowlisted reference fields ONLY when safeRefState === 'details'
  const safeRefs: SafePdfReferenceItem[] =
    safeRefState === 'details' && Array.isArray(params.printableReferences)
      ? params.printableReferences.map((ref) => ({
          name: String(ref.name || '').trim(),
          position: String(ref.position || '').trim(),
          organisation: String(ref.organisation || '').trim(),
          relationship: String(ref.relationship || '').trim(),
          email: String(ref.email || '').trim(),
          phone: String(ref.phone || '').trim(),
        }))
      : [];

  if (safeRefState === 'details' && safeRefs.length === 0) {
    safeRefState = 'upon_request';
  }

  const contentVisible = getVisibleResumeSections(
    safeData,
    effective.section_order,
    safeRefState,
    safeRefs.length
  );
  const layoutPlan = planResumeLayoutSections(effective, contentVisible);
  const visibleSections = getVisibleResumeSections(
    safeData,
    effective.section_order,
    safeRefState,
    safeRefs.length,
    effective.section_visibility
  );

  const theme =
    RESUME_COLOR_THEME_TOKENS[effective.color_theme as ResumeColorTheme] ||
    RESUME_COLOR_THEME_TOKENS.navy_teal;
  const fontSpec = getResumePdfFontSpec(effective.font_preset);
  const spacing =
    RESUME_PDF_SPACING_TOKENS[effective.spacing] || RESUME_PDF_SPACING_TOKENS.standard;
  const pageDimensions = getResumePdfPageDimensions(effective.page_size);
  const showBranding =
    effective.template_id !== 'ats_friendly' && effective.show_sahara_branding === true;

  const filename = buildSafeResumePdfFilename(safeData.full_name, effective.language);
  const metadata = buildSafeResumePdfMetadata(safeData.full_name, effective.language);
  const unicode = analyzeResumeUnicodeNeeds(safeData, safeRefs);

  return {
    templateId: effective.template_id,
    effectivePrefs: effective,
    docLanguage: effective.language,
    pageDimensions,
    theme,
    fontSpec,
    spacing,
    layoutPlan,
    visibleSections,
    data: safeData,
    referenceDisplayState: safeRefState,
    printableReferences: safeRefs,
    showBranding,
    filename,
    metadata,
    unicode,
  };
}

// ---------------------------------------------------------------------------
// 9. Async PDF Export Snapshot & Invalidation Policy (Section 25 & 30)
// ---------------------------------------------------------------------------

export interface ResumePdfExportSnapshot {
  sessionKey: string;
  requestId: number;
  settingsFingerprint: string;
  referenceFingerprint: string;
  profileFingerprint: string;
}

export function buildPdfSettingsFingerprint(prefs: ResumePreferences): string {
  const { effective } = resolveEffectiveResumePreferences(prefs);
  const visFlags = RESUME_SECTION_IDS.map((sec) =>
    effective.section_visibility[sec] ? '1' : '0'
  ).join('');
  return [
    effective.template_id,
    effective.color_theme,
    effective.font_preset,
    effective.page_size,
    effective.layout,
    effective.language,
    effective.spacing,
    effective.show_sahara_branding ? '1' : '0',
    effective.reference_display_mode,
    effective.section_order.join(','),
    visFlags,
  ].join('|');
}

export function buildPdfReferenceFingerprint(
  refDisplayState: EffectiveReferenceDisplayState,
  refSessionConfirmed: boolean,
  printableCount: number
): string {
  return `${refDisplayState}|${refSessionConfirmed ? 'confirmed' : 'unconfirmed'}|${printableCount}`;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildPdfProfileFingerprint(data: SafeResumeDocumentData): string {
  const serialized = JSON.stringify({
    full_name: data.full_name,
    headline: data.headline,
    email: data.email,
    phone: data.phone,
    current_location: data.current_location,
    academic_stage: data.academic_stage,
    is_current_student: data.is_current_student,
    expected_graduation_month: data.expected_graduation_month,
    career_summary: data.career_summary,
    links: data.links,
    education: data.education,
    work_experiences: data.work_experiences,
    projects: data.projects,
    activities_awards: data.activities_awards,
    certifications: data.certifications,
    skills: data.skills,
    languages: data.languages,
  });
  return `${data.full_name}|${serialized.length}|${fnv1aHex(serialized)}`;
}

/**
 * Verifies whether an in-flight PDF generation result is still valid to deliver.
 * Any change to account/session/demo workspace, resume settings, reference confirmation/mode,
 * or profile data immediately invalidates the obsolete export so stale or withdrawn
 * private reference content is NEVER delivered.
 */
export function isPdfExportSnapshotCurrent(
  snapshot: ResumePdfExportSnapshot,
  live: {
    sessionKey: string;
    latestRequestId: number;
    settingsFingerprint: string;
    referenceFingerprint: string;
    profileFingerprint: string;
  }
): boolean {
  return (
    snapshot.requestId === live.latestRequestId &&
    snapshot.sessionKey === live.sessionKey &&
    snapshot.settingsFingerprint === live.settingsFingerprint &&
    snapshot.referenceFingerprint === live.referenceFingerprint &&
    snapshot.profileFingerprint === live.profileFingerprint
  );
}
