import {
  CURRENT_RESUME_PREFERENCES_VERSION,
  RESUME_SECTION_IDS,
  type ResumeColorTheme,
  type ResumeFontPreset,
  type ResumeLanguage,
  type ResumeLayout,
  type ResumePageSize,
  type ResumePreferences,
  type ResumeSectionId,
  type ResumeSpacingPreset,
  type ResumeTemplateId,
} from './profileContracts.ts';

/**
 * SaHARA — Step 5E Single Source of Truth for Resume Template Defaults,
 * Controlled Design Tokens, Layout Planning, and Effective Preference Resolution.
 *
 * Leaf module: imports ONLY pure types/constants from `profileContracts.ts` so both
 * `profileFoundation.ts` and `resumeBuilder.ts` (and backend/frontend) can import it
 * with zero circular dependencies.
 */

export interface ResumeTemplateDefaultSpec {
  id: ResumeTemplateId;
  layout: ResumeLayout;
  atsSafe: boolean;
  color_theme: ResumeColorTheme;
  font_preset: ResumeFontPreset;
  defaultSectionOrder: readonly ResumeSectionId[];
  sidebarSections?: readonly ResumeSectionId[];
  fontClass: 'sans' | 'serif' | 'technical';
}

export const RESUME_TEMPLATE_DEFAULTS: Readonly<
  Record<ResumeTemplateId, ResumeTemplateDefaultSpec>
> = {
  ats_friendly: {
    id: 'ats_friendly',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'charcoal_mono',
    font_preset: 'inter_clean',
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
    fontClass: 'sans',
  },
  classic: {
    id: 'classic',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'classic_slate',
    font_preset: 'georgia_classic',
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
    fontClass: 'serif',
  },
  modern: {
    id: 'modern',
    layout: 'two_column',
    atsSafe: false,
    color_theme: 'navy_teal',
    font_preset: 'inter_clean',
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
    fontClass: 'sans',
  },
  professional: {
    id: 'professional',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'navy_teal',
    font_preset: 'inter_clean',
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
    fontClass: 'sans',
  },
  executive: {
    id: 'executive',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'classic_slate',
    font_preset: 'source_serif',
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
    fontClass: 'serif',
  },
  creative: {
    id: 'creative',
    layout: 'two_column',
    atsSafe: false,
    color_theme: 'navy_teal',
    font_preset: 'inter_clean',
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
    fontClass: 'sans',
  },
  fresh_graduate: {
    id: 'fresh_graduate',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'navy_teal',
    font_preset: 'inter_clean',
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
    fontClass: 'sans',
  },
  stem_technical: {
    id: 'stem_technical',
    layout: 'single_column',
    atsSafe: true,
    color_theme: 'navy_teal',
    font_preset: 'ibm_plex',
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
    fontClass: 'technical',
  },
} as const;

export function getTemplateDefaultSpec(
  templateId: ResumeTemplateId
): ResumeTemplateDefaultSpec {
  return RESUME_TEMPLATE_DEFAULTS[templateId] || RESUME_TEMPLATE_DEFAULTS.ats_friendly;
}

// ---------------------------------------------------------------------------
// Central Colour Theme Token Registry (All 6 Approved Themes)
// ---------------------------------------------------------------------------

export interface ResumeColorThemeTokens {
  id: ResumeColorTheme;
  primary: string;
  accent: string;
  accentText: string;
  lightSurface: string;
  border: string;
  subtleBorder: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  headerLink: string;
}

export const RESUME_COLOR_THEME_TOKENS: Readonly<
  Record<ResumeColorTheme, ResumeColorThemeTokens>
> = {
  navy_teal: {
    id: 'navy_teal',
    primary: '#0D2942',
    accent: '#008278',
    accentText: '#006B63',
    lightSurface: '#EEF7F6',
    border: '#BEECE8',
    subtleBorder: '#DCE7E6',
    headerBg: '#0D2942',
    headerText: '#FFFFFF',
    headerMuted: '#BEECE8',
    headerLink: '#E2E8F0',
  },
  classic_slate: {
    id: 'classic_slate',
    primary: '#1E293B',
    accent: '#475569',
    accentText: '#334155',
    lightSurface: '#F1F5F9',
    border: '#CBD5E1',
    subtleBorder: '#E2E8F0',
    headerBg: '#1E293B',
    headerText: '#FFFFFF',
    headerMuted: '#CBD5E1',
    headerLink: '#F1F5F9',
  },
  forest_emerald: {
    id: 'forest_emerald',
    primary: '#14532D',
    accent: '#047857',
    accentText: '#065F46',
    lightSurface: '#ECFDF5',
    border: '#A7F3D0',
    subtleBorder: '#D1FAE5',
    headerBg: '#14532D',
    headerText: '#FFFFFF',
    headerMuted: '#A7F3D0',
    headerLink: '#ECFDF5',
  },
  burgundy_ink: {
    id: 'burgundy_ink',
    primary: '#581C35',
    accent: '#9D3659',
    accentText: '#831843',
    lightSurface: '#FDF2F8',
    border: '#FBCFE8',
    subtleBorder: '#F5D0E3',
    headerBg: '#581C35',
    headerText: '#FFFFFF',
    headerMuted: '#FBCFE8',
    headerLink: '#FDF2F8',
  },
  charcoal_mono: {
    id: 'charcoal_mono',
    primary: '#171717',
    accent: '#404040',
    accentText: '#262626',
    lightSurface: '#F5F5F5',
    border: '#D4D4D4',
    subtleBorder: '#E5E5E5',
    headerBg: '#171717',
    headerText: '#FFFFFF',
    headerMuted: '#D4D4D4',
    headerLink: '#F5F5F5',
  },
  royal_blue: {
    id: 'royal_blue',
    primary: '#1E3A8A',
    accent: '#2563EB',
    accentText: '#1D4ED8',
    lightSurface: '#EFF6FF',
    border: '#BFDBFE',
    subtleBorder: '#DBEAFE',
    headerBg: '#1E3A8A',
    headerText: '#FFFFFF',
    headerMuted: '#BFDBFE',
    headerLink: '#EFF6FF',
  },
} as const;

// ---------------------------------------------------------------------------
// Central Font Preset Registry (All 5 Approved Presets)
// Uses locally installed/bundled fonts & cross-platform system fallback stacks.
// Bundled Google Fonts in index.html: Plus Jakarta Sans, IBM Plex Mono.
// ---------------------------------------------------------------------------

export interface ResumeFontPresetTokens {
  id: ResumeFontPreset;
  fontFamily: string;
  headingFamily: string;
  monoFamily: string;
  letterSpacingBody: string;
}

export const RESUME_FONT_PRESET_TOKENS: Readonly<
  Record<ResumeFontPreset, ResumeFontPresetTokens>
> = {
  inter_clean: {
    id: 'inter_clean',
    fontFamily: '"Inter", "Plus Jakarta Sans", Arial, Helvetica, sans-serif',
    headingFamily: '"Inter", "Plus Jakarta Sans", Arial, Helvetica, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    letterSpacingBody: '0em',
  },
  source_serif: {
    id: 'source_serif',
    fontFamily: '"Source Serif 4", Georgia, "Times New Roman", serif',
    headingFamily: '"Source Serif 4", Georgia, "Times New Roman", serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    letterSpacingBody: '0.005em',
  },
  ibm_plex: {
    id: 'ibm_plex',
    fontFamily: '"IBM Plex Sans", "Plus Jakarta Sans", Arial, sans-serif',
    headingFamily: '"IBM Plex Sans", "Plus Jakarta Sans", Arial, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    letterSpacingBody: '0.008em',
  },
  georgia_classic: {
    id: 'georgia_classic',
    fontFamily: 'Georgia, "Times New Roman", Times, serif',
    headingFamily: 'Georgia, "Times New Roman", Times, serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    letterSpacingBody: '0.01em',
  },
  system_sans: {
    id: 'system_sans',
    fontFamily: 'Arial, Helvetica, ui-sans-serif, system-ui, sans-serif',
    headingFamily: 'Arial, Helvetica, ui-sans-serif, system-ui, sans-serif',
    monoFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    letterSpacingBody: '0em',
  },
} as const;

// ---------------------------------------------------------------------------
// Controlled Spacing Design Tokens (compact | standard | relaxed)
// ---------------------------------------------------------------------------

export interface ResumeSpacingTokens {
  id: ResumeSpacingPreset;
  sectionGap: string;
  entryGap: string;
  paraMt: string;
  bulletGap: string;
  headingMb: string;
  sheetPadY: string;
  sheetPadX: string;
  lineHeight: string;
}

export const RESUME_SPACING_TOKENS: Readonly<
  Record<ResumeSpacingPreset, ResumeSpacingTokens>
> = {
  compact: {
    id: 'compact',
    sectionGap: '0.8rem',
    entryGap: '0.55rem',
    paraMt: '0.2rem',
    bulletGap: '0.15rem',
    headingMb: '0.35rem',
    sheetPadY: '1.25rem',
    sheetPadX: '1.75rem',
    lineHeight: '1.42',
  },
  standard: {
    id: 'standard',
    sectionGap: '1.25rem',
    entryGap: '0.85rem',
    paraMt: '0.35rem',
    bulletGap: '0.25rem',
    headingMb: '0.55rem',
    sheetPadY: '1.75rem',
    sheetPadX: '2.25rem',
    lineHeight: '1.52',
  },
  relaxed: {
    id: 'relaxed',
    sectionGap: '1.75rem',
    entryGap: '1.2rem',
    paraMt: '0.5rem',
    bulletGap: '0.4rem',
    headingMb: '0.75rem',
    sheetPadY: '2.25rem',
    sheetPadX: '2.5rem',
    lineHeight: '1.64',
  },
} as const;

// ---------------------------------------------------------------------------
// Controlled Paper Size Registry (A4 | Letter)
// ---------------------------------------------------------------------------

export interface ResumePageSizeTokens {
  id: ResumePageSize;
  widthMm: number;
  heightMm: number;
  maxWidthCss: string;
  cssPageSize: 'A4' | 'letter';
  marginCss: string;
}

export const RESUME_PAGE_SIZE_TOKENS: Readonly<
  Record<ResumePageSize, ResumePageSizeTokens>
> = {
  A4: {
    id: 'A4',
    widthMm: 210,
    heightMm: 297,
    maxWidthCss: '210mm',
    cssPageSize: 'A4',
    marginCss: '12mm 14mm',
  },
  Letter: {
    id: 'Letter',
    widthMm: 215.9,
    heightMm: 279.4,
    maxWidthCss: '215.9mm',
    cssPageSize: 'letter',
    marginCss: '12.7mm 14mm',
  },
} as const;

// ---------------------------------------------------------------------------
// Effective Preferences, ATS-Friendly Restrictions & Layout Planning
// ---------------------------------------------------------------------------

export type AtsRestrictedField =
  | 'layout'
  | 'color_theme'
  | 'show_sahara_branding'
  | 'show_photo';

export interface EffectiveResumePreferencesResult {
  effective: ResumePreferences;
  atsRestricted: boolean;
  restrictedFields: AtsRestrictedField[];
}

export function buildDefaultSectionVisibility(): Record<ResumeSectionId, boolean> {
  return {
    summary: true,
    education: true,
    experience: true,
    projects: true,
    skills: true,
    certifications: true,
    activities_awards: true,
    languages: true,
    references: true,
  };
}

export function createCanonicalDefaultPreferences(
  templateId: ResumeTemplateId = 'ats_friendly',
  language: ResumeLanguage = 'en'
): ResumePreferences {
  const spec = getTemplateDefaultSpec(templateId);
  return {
    schema_version: CURRENT_RESUME_PREFERENCES_VERSION,
    template_id: spec.id,
    color_theme: spec.color_theme,
    font_preset: spec.font_preset,
    page_size: 'A4',
    layout: spec.layout,
    section_order: [...spec.defaultSectionOrder],
    section_visibility: buildDefaultSectionVisibility(),
    language,
    show_photo: false,
    show_sahara_branding: false,
    reference_display_mode: 'upon_request',
    spacing: 'standard',
  };
}

export function normalizeCanonicalSectionOrder(
  order: readonly ResumeSectionId[] | undefined,
  fallbackOrder: readonly ResumeSectionId[] = RESUME_SECTION_IDS
): ResumeSectionId[] {
  const validSet = new Set<string>(RESUME_SECTION_IDS);
  const seen = new Set<string>();
  const out: ResumeSectionId[] = [];
  if (Array.isArray(order)) {
    for (const sec of order) {
      if (typeof sec === 'string' && validSet.has(sec) && !seen.has(sec)) {
        seen.add(sec);
        out.push(sec as ResumeSectionId);
      }
    }
  }
  for (const sec of fallbackOrder) {
    if (!seen.has(sec)) {
      seen.add(sec);
      out.push(sec);
    }
  }
  for (const sec of RESUME_SECTION_IDS) {
    if (!seen.has(sec)) {
      seen.add(sec);
      out.push(sec);
    }
  }
  return out;
}

/**
 * Resolves the effective preferences consumed by ALL renderers (preview & print).
 * - Always forces `show_photo: false` during Step 5E (photo upload reserved for Step 5F).
 * - When `template_id === 'ats_friendly'`, enforces:
 *   - `layout: 'single_column'`
 *   - `color_theme: 'charcoal_mono'`
 *   - `show_sahara_branding: false`
 *   - `show_photo: false`
 */
export function resolveEffectiveResumePreferences(
  prefs: ResumePreferences
): EffectiveResumePreferencesResult {
  const spec = getTemplateDefaultSpec(prefs.template_id);
  const isAts = spec.id === 'ats_friendly';
  const restrictedFields: AtsRestrictedField[] = ['show_photo'];

  if (isAts) {
    restrictedFields.push('layout', 'color_theme', 'show_sahara_branding');
  }

  const effective: ResumePreferences = {
    schema_version: prefs.schema_version,
    template_id: spec.id,
    color_theme: isAts ? 'charcoal_mono' : prefs.color_theme,
    font_preset: prefs.font_preset,
    page_size: prefs.page_size,
    layout: isAts ? 'single_column' : prefs.layout,
    section_order: normalizeCanonicalSectionOrder(
      prefs.section_order,
      spec.defaultSectionOrder
    ),
    section_visibility: {
      ...buildDefaultSectionVisibility(),
      ...prefs.section_visibility,
    },
    language: prefs.language,
    show_photo: false,
    show_sahara_branding: isAts ? false : Boolean(prefs.show_sahara_branding),
    reference_display_mode: prefs.reference_display_mode,
    spacing: prefs.spacing,
  };

  return {
    effective,
    atsRestricted: isAts,
    restrictedFields,
  };
}

/**
 * Secondary-column section allowlist for two-column layouts.
 * Guarantees every visible section appears in at most one column with zero duplication
 * and preserves the user's relative ordering within each column.
 */
export const TWO_COLUMN_SIDEBAR_SECTIONS: ReadonlySet<ResumeSectionId> = new Set([
  'skills',
  'languages',
  'certifications',
]);

export interface PlannedResumeLayout {
  isTwoColumn: boolean;
  primarySections: ResumeSectionId[];
  sidebarSections: ResumeSectionId[];
}

export function planResumeLayoutSections(
  effective: ResumePreferences,
  visibleContentSections: readonly ResumeSectionId[]
): PlannedResumeLayout {
  const visibleSet = new Set(visibleContentSections);
  const orderedVisible = effective.section_order.filter(
    (sec) => effective.section_visibility[sec] === true && visibleSet.has(sec)
  );

  if (effective.layout !== 'two_column' || effective.template_id === 'ats_friendly') {
    return {
      isTwoColumn: false,
      primarySections: orderedVisible,
      sidebarSections: [],
    };
  }

  const sidebarSections: ResumeSectionId[] = [];
  const primarySections: ResumeSectionId[] = [];

  for (const sec of orderedVisible) {
    if (TWO_COLUMN_SIDEBAR_SECTIONS.has(sec)) {
      sidebarSections.push(sec);
    } else {
      primarySections.push(sec);
    }
  }

  return {
    isTwoColumn: true,
    primarySections,
    sidebarSections,
  };
}

function sameOrder(a: readonly ResumeSectionId[], b: readonly ResumeSectionId[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Predictable template-switching policy (Step 5E Section 26):
 * - Preserves document language, paper size, spacing, section visibility, and reference mode.
 * - Preserves customised colour theme, font preset, layout, and section order when the user
 *   had explicitly changed them away from the previous template's defaults.
 * - Adopts the next template's canonical defaults for settings that were still at the
 *   previous template's default (so switching to Modern/Creative uses two-column, Classic uses
 *   serif, Fresh Graduate puts education first, etc.).
 * - Immediately applies ATS-Friendly canonical constraints when switching to `ats_friendly`
 *   so displayed controls, draft state, preview, and print always stay 100% aligned.
 */
export function applyTemplateSwitch(
  current: ResumePreferences,
  nextTemplateId: ResumeTemplateId
): ResumePreferences {
  if (current.template_id === nextTemplateId) {
    return resolveEffectiveResumePreferences(current).effective;
  }

  const prevSpec = getTemplateDefaultSpec(current.template_id);
  const nextSpec = getTemplateDefaultSpec(nextTemplateId);

  const layoutCustomised = current.layout !== prevSpec.layout;
  const colorCustomised = current.color_theme !== prevSpec.color_theme;
  const fontCustomised = current.font_preset !== prevSpec.font_preset;
  const orderCustomised = !sameOrder(current.section_order, prevSpec.defaultSectionOrder);

  const nextDraft: ResumePreferences = {
    schema_version: CURRENT_RESUME_PREFERENCES_VERSION,
    template_id: nextSpec.id,
    color_theme: colorCustomised ? current.color_theme : nextSpec.color_theme,
    font_preset: fontCustomised ? current.font_preset : nextSpec.font_preset,
    page_size: current.page_size,
    layout: layoutCustomised ? current.layout : nextSpec.layout,
    section_order: orderCustomised
      ? [...current.section_order]
      : [...nextSpec.defaultSectionOrder],
    section_visibility: { ...current.section_visibility },
    language: current.language,
    show_photo: false,
    show_sahara_branding: current.show_sahara_branding,
    reference_display_mode: current.reference_display_mode,
    spacing: current.spacing,
  };

  return resolveEffectiveResumePreferences(nextDraft).effective;
}

export function areResumePreferencesEqual(
  a: ResumePreferences,
  b: ResumePreferences
): boolean {
  if (
    a.schema_version !== b.schema_version ||
    a.template_id !== b.template_id ||
    a.color_theme !== b.color_theme ||
    a.font_preset !== b.font_preset ||
    a.page_size !== b.page_size ||
    a.layout !== b.layout ||
    a.language !== b.language ||
    a.show_photo !== b.show_photo ||
    a.show_sahara_branding !== b.show_sahara_branding ||
    a.reference_display_mode !== b.reference_display_mode ||
    a.spacing !== b.spacing
  ) {
    return false;
  }
  if (!sameOrder(a.section_order, b.section_order)) {
    return false;
  }
  for (const sec of RESUME_SECTION_IDS) {
    if (a.section_visibility[sec] !== b.section_visibility[sec]) {
      return false;
    }
  }
  return true;
}

/**
 * Produces strictly controlled local CSS custom properties for the active resume sheet.
 * Zero arbitrary user CSS is ever accepted or interpolated.
 */
export function buildResumeDocumentCssVars(
  effective: ResumePreferences
): Record<string, string> {
  const theme =
    RESUME_COLOR_THEME_TOKENS[effective.color_theme] ||
    RESUME_COLOR_THEME_TOKENS.navy_teal;
  const font =
    RESUME_FONT_PRESET_TOKENS[effective.font_preset] ||
    RESUME_FONT_PRESET_TOKENS.inter_clean;
  const spacing =
    RESUME_SPACING_TOKENS[effective.spacing] || RESUME_SPACING_TOKENS.standard;

  return {
    '--r-primary': theme.primary,
    '--r-accent': theme.accent,
    '--r-accent-text': theme.accentText,
    '--r-surface': theme.lightSurface,
    '--r-border': theme.border,
    '--r-subtle-border': theme.subtleBorder,
    '--r-header-bg': theme.headerBg,
    '--r-header-text': theme.headerText,
    '--r-header-muted': theme.headerMuted,
    '--r-header-link': theme.headerLink,
    '--r-font-body': font.fontFamily,
    '--r-font-heading': font.headingFamily,
    '--r-font-mono': font.monoFamily,
    '--r-letter-spacing': font.letterSpacingBody,
    '--r-section-gap': spacing.sectionGap,
    '--r-entry-gap': spacing.entryGap,
    '--r-para-mt': spacing.paraMt,
    '--r-bullet-gap': spacing.bulletGap,
    '--r-heading-mb': spacing.headingMb,
    '--r-sheet-pad-y': spacing.sheetPadY,
    '--r-sheet-pad-x': spacing.sheetPadX,
    '--r-line-height': spacing.lineHeight,
  };
}
