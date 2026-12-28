import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Check,
  Compass,
  FolderGit2,
  GraduationCap,
  Link2,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react';
import { api, ApiError } from '../lib/apiClient';
import {
  TRANSLATIONS,
  getAvailabilityLabel,
  getDisciplineLabel,
  getEmploymentStatusOptionCopy,
  getExperienceLabel,
  getLocationLabel,
  getQualificationLabel,
  getTranscriptStatusLabel,
  interpolate,
  localizeErrorMessage,
  type Locale,
} from '../shared/i18n';
import {
  AVAILABILITY_OPTIONS,
  DISCIPLINE_SKILL_SUGGESTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  EXPERIENCE_YEARS_OPTIONS,
  GRADUATION_YEAR_OPTIONS,
  LANGUAGE_OPTIONS,
  PRACTICAL_SKILL_SUGGESTIONS,
  PROFILE_FIELD_MAX_LENGTHS,
  QUALIFICATION_LEVEL_OPTIONS,
  SABAH_LOCATIONS,
  SOFT_SKILL_SUGGESTIONS,
  TRANSCRIPT_STATUS_OPTIONS,
  containsSensitiveIdData,
  findSensitiveIdField,
  isStandardAvailability,
  isStandardExperienceYears,
  isValidGraduationYear,
  validateExpectedSalary,
  validatePortfolioUrl,
  type ProfileLengthFieldKey,
} from '../shared/logic';
import {
  ACADEMIC_STAGE_LABELS,
  ACADEMIC_STAGE_VALUES,
  EXTENDED_FIELD_MAX_LENGTHS,
  OPPORTUNITY_PREFERENCE_LABELS,
  OPPORTUNITY_PREFERENCE_VALUES,
  type AcademicStage,
  type ExtendedGraduateProfileFields,
  type OpportunityPreference,
  type ProfessionalReferenceEntry,
} from '../shared/profileContracts';
import {
  createEmptyExtendedProfileFields,
  validateCgpaPair,
  validateYearMonth,
} from '../shared/profileFoundation';
import type {
  EmploymentStatus,
  GraduateProfile,
  QualificationLevel,
  TranscriptStatus,
} from '../shared/types';
import {
  ErrorAlert,
  InlineFieldError,
  SkillTagInput,
  SuccessBanner,
  focusFieldById,
} from './SharedUI';
import { MonthYearPicker } from './ProfileFormControls';
import {
  ActivitiesAwardsEditor,
  AdditionalEducationEditor,
  DetailedCertificationsEditor,
  OtherLinksEditor,
  PrivateReferencesEditor,
  ProjectsEditor,
  WorkExperienceEditor,
  type StructuredDraftState,
} from './StructuredSectionEditors';
import {
  CORE_LEGACY_EDITABLE_KEYS,
  computeDirtyLayerSummary,
  evaluateSaveAndContinueOutcome,
  parseOptionalDecimalDraftInput,
  reconcileCoreDraftAfterSave,
  reconcileExtendedDraftAfterSave,
  reconcileReferencesDraftAfterSave,
  type SaveAndContinueOutcome,
} from '../shared/profileSaveLifecycle';
import { useModalFocusTrap } from '../lib/useModalFocusTrap';
import {
  parseTrustedServerFieldPath,
  type ProfileEditorSectionId,
  type StructuredArrayFieldKey,
  type StructuredExternalError,
  type ValidatedScalarFieldKey,
} from '../shared/profileValidationMap';

export type { ProfileEditorSectionId };

export const PROFILE_EDITOR_SECTION_ORDER: readonly ProfileEditorSectionId[] = [
  'personal',
  'academic',
  'preferences',
  'work',
  'projects',
  'activities',
  'skills',
  'links',
  'references',
] as const;

type ValidatedFieldKey = ValidatedScalarFieldKey;

const FIELD_META: Record<
  ValidatedFieldKey,
  { section: ProfileEditorSectionId; elementId: string }
> = {
  full_name: { section: 'personal', elementId: 'prof-name' },
  phone: { section: 'personal', elementId: 'prof-phone' },
  headline: { section: 'personal', elementId: 'prof-headline' },
  current_location: { section: 'personal', elementId: 'prof-current-location' },
  career_summary: { section: 'personal', elementId: 'prof-summary' },
  institution: { section: 'academic', elementId: 'prof-inst' },
  faculty: { section: 'academic', elementId: 'prof-fac' },
  programme: { section: 'academic', elementId: 'prof-prog' },
  graduation_year: { section: 'academic', elementId: 'prof-year' },
  expected_graduation_month: { section: 'academic', elementId: 'prof-exp-grad-month' },
  cgpa: { section: 'academic', elementId: 'prof-cgpa' },
  preferred_field: { section: 'preferences', elementId: 'prof-field' },
  expected_salary_rm: { section: 'preferences', elementId: 'prof-sal' },
  internship_org: { section: 'work', elementId: 'prof-int-org' },
  internship_role: { section: 'work', elementId: 'prof-int-role' },
  internship_summary: { section: 'work', elementId: 'prof-int-summary' },
  fyp_title: { section: 'projects', elementId: 'prof-fyp-title' },
  fyp_summary: { section: 'projects', elementId: 'prof-fyp-summary' },
  portfolio_url: { section: 'links', elementId: 'prof-url' },
  linkedin_url: { section: 'links', elementId: 'prof-linkedin' },
  github_url: { section: 'links', elementId: 'prof-github' },
};

const SECTION_FORM_ID_MAP: Partial<Record<ProfileEditorSectionId, string>> = {
  academic: 'edu-entry-form',
  work: 'work-entry-form',
  projects: 'proj-entry-form',
  activities: 'act-entry-form',
  skills: 'cert-entry-form',
  links: 'other-link-entry-form',
  references: 'ref-entry-form',
};

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function cloneExtended(
  ext: Required<ExtendedGraduateProfileFields>
): Required<ExtendedGraduateProfileFields> {
  return {
    academic_stage: ext.academic_stage,
    opportunity_preference: ext.opportunity_preference,
    expected_graduation_month: ext.expected_graduation_month,
    cgpa: ext.cgpa,
    cgpa_scale: ext.cgpa_scale,
    headline: ext.headline,
    current_location: ext.current_location,
    linkedin_url: ext.linkedin_url,
    github_url: ext.github_url,
    other_links: ext.other_links.map((item) => ({ ...item })),
    additional_education: ext.additional_education.map((item) => ({
      ...item,
      relevant_coursework: [...item.relevant_coursework],
    })),
    work_experiences: ext.work_experiences.map((item) => ({
      ...item,
      highlights: [...item.highlights],
    })),
    projects: ext.projects.map((item) => ({
      ...item,
      technologies: [...item.technologies],
      highlights: [...item.highlights],
    })),
    activities_awards: ext.activities_awards.map((item) => ({ ...item })),
    detailed_certifications: ext.detailed_certifications.map((item) => ({ ...item })),
  };
}

function cloneReferences(entries: ProfessionalReferenceEntry[]): ProfessionalReferenceEntry[] {
  return entries.map((item) => ({ ...item }));
}

function extractExtendedFields(
  res: Required<ExtendedGraduateProfileFields>
): Required<ExtendedGraduateProfileFields> {
  const empty = createEmptyExtendedProfileFields();
  return cloneExtended({
    ...empty,
    academic_stage: res.academic_stage ?? null,
    opportunity_preference: res.opportunity_preference ?? null,
    expected_graduation_month: res.expected_graduation_month ?? null,
    cgpa: res.cgpa ?? null,
    cgpa_scale: res.cgpa_scale ?? null,
    headline: res.headline ?? '',
    current_location: res.current_location ?? '',
    linkedin_url: res.linkedin_url ?? '',
    github_url: res.github_url ?? '',
    other_links: Array.isArray(res.other_links) ? res.other_links : [],
    additional_education: Array.isArray(res.additional_education) ? res.additional_education : [],
    work_experiences: Array.isArray(res.work_experiences) ? res.work_experiences : [],
    projects: Array.isArray(res.projects) ? res.projects : [],
    activities_awards: Array.isArray(res.activities_awards) ? res.activities_awards : [],
    detailed_certifications: Array.isArray(res.detailed_certifications)
      ? res.detailed_certifications
      : [],
  });
}

function parseOptionalNumberInput(raw: string): number | null | 'invalid' {
  if (raw === '') return null;
  if (raw.trim() === '') return 'invalid';
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return 'invalid';
  const num = Number(raw);
  return Number.isFinite(num) ? num : 'invalid';
}

export interface EditorSaveBlockInfo {
  kind: 'unfinished_entry' | 'validation' | 'save_failed' | 'newer_edits' | 'busy' | 'session_invalidated';
  message?: string;
  section?: ProfileEditorSectionId;
  elementId?: string;
  expired?: boolean;
}

export interface GraduateProfileEditorHandle {
  saveAllDirty: () => Promise<SaveAndContinueOutcome>;
  discardAllDirty: () => void;
  hasUnfinishedEntry: () => boolean;
  hasUnsavedChanges: () => boolean;
  requestSectionChange: (nextSection: ProfileEditorSectionId, focusElId?: string) => boolean;
  hasOpenSectionDialog: () => boolean;
  getLastSaveBlockInfo: () => EditorSaveBlockInfo | null;
  focusBlockedTarget: () => void;
}

export interface GraduateProfileEditorProps {
  profile: GraduateProfile;
  accountEmail: string;
  activeSection: ProfileEditorSectionId;
  onSectionChange: (section: ProfileEditorSectionId) => void;
  onProfileUpdated: (saved: GraduateProfile) => void;
  onOpenResume: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onUnfinishedEntryChange?: (hasUnfinished: boolean) => void;
  onSectionDialogChange?: (open: boolean) => void;
  editorHandleRef?: React.MutableRefObject<GraduateProfileEditorHandle | null>;
  locale: Locale;
  sessionResetKey: string;
}

export const GraduateProfileEditor: React.FC<GraduateProfileEditorProps> = ({
  profile,
  accountEmail,
  activeSection,
  onSectionChange,
  onProfileUpdated,
  onOpenResume,
  onDirtyChange,
  onUnfinishedEntryChange,
  onSectionDialogChange,
  editorHandleRef,
  locale,
  sessionResetKey,
}) => {
  const t = TRANSLATIONS[locale];
  const g = t.gradPortal;
  const w = t.wizard;
  const pe = t.profileEditor;

  // --- Layer 1: Core legacy profile state ---
  const [savedCore, setSavedCore] = useState<GraduateProfile>(profile);
  const [coreDraft, setCoreDraft] = useState<GraduateProfile>(profile);
  const [salaryInput, setSalaryInput] = useState<string>(
    profile.expected_salary_rm !== null && profile.expected_salary_rm !== undefined
      ? String(profile.expected_salary_rm)
      : ''
  );
  const [disciplinePreset, setDisciplinePreset] = useState<string>('Software Engineering');

  // --- Layer 2: Extended 15-field state (owner-only) ---
  const [savedExt, setSavedExt] = useState<Required<ExtendedGraduateProfileFields>>(() =>
    createEmptyExtendedProfileFields()
  );
  const [extDraft, setExtDraft] = useState<Required<ExtendedGraduateProfileFields>>(() =>
    createEmptyExtendedProfileFields()
  );
  const [cgpaInput, setCgpaInput] = useState<string>('');
  const [cgpaScaleInput, setCgpaScaleInput] = useState<string>('');
  const [extLoaded, setExtLoaded] = useState<boolean>(false);
  const [extLoading, setExtLoading] = useState<boolean>(true);
  const [extLoadError, setExtLoadError] = useState<string>('');

  // --- Layer 3: Private professional references state (strictly owner-only) ---
  const [savedRefs, setSavedRefs] = useState<ProfessionalReferenceEntry[]>([]);
  const [refsDraft, setRefsDraft] = useState<ProfessionalReferenceEntry[]>([]);
  const [refsLoading, setRefsLoading] = useState<boolean>(true);
  const [refsLoadError, setRefsLoadError] = useState<string>('');
  const [refsSaving, setRefsSaving] = useState<boolean>(false);
  const [refsSaveError, setRefsSaveError] = useState<string>('');
  const [refsSaveSuccess, setRefsSaveSuccess] = useState<string>('');

  // --- Shared Section 1–8 save & validation state ---
  const [savingMain, setSavingMain] = useState<boolean>(false);
  const [saveMainError, setSaveMainError] = useState<string>('');
  const [saveMainSuccess, setSaveMainSuccess] = useState<string>('');
  const [coreLayerError, setCoreLayerError] = useState<boolean>(false);
  const [extLayerError, setExtLayerError] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ValidatedFieldKey, string>>>({});
  const [crossSectionErrorTarget, setCrossSectionErrorTarget] = useState<{
    section: ProfileEditorSectionId;
    elementId: string;
    message: string;
  } | null>(null);

  // --- Unfinished structured entry & server field mapping state (UX-5C-001, VAL-5C-002) ---
  const [structuredDraftState, setStructuredDraftState] = useState<StructuredDraftState>({
    open: false,
    dirty: false,
  });
  const [discardSignal, setDiscardSignal] = useState<number>(0);
  const [unfinishedSaveNotice, setUnfinishedSaveNotice] = useState<string>('');
  const [pendingSectionSwitch, setPendingSectionSwitch] = useState<{
    next: ProfileEditorSectionId;
    focusElId?: string;
  } | null>(null);
  const [structuredExternalErrors, setStructuredExternalErrors] = useState<
    Partial<Record<StructuredArrayFieldKey, StructuredExternalError>>
  >({});

  // Monotonic sequence & latest-draft refs for stale response protection (UX-5C-003)
  const sessionGenRef = useRef<number>(0);
  const extLoadSeqRef = useRef<number>(0);
  const refsLoadSeqRef = useRef<number>(0);
  const savingMainRef = useRef<boolean>(false);
  const savingRefsRef = useRef<boolean>(false);
  const externalErrorSeqRef = useRef<number>(0);
  const lastResetKeyRef = useRef<string>(`${profile.id}:${profile.user_id}:${sessionResetKey}`);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;
  const activeSectionRef = useRef<ProfileEditorSectionId>(activeSection);
  activeSectionRef.current = activeSection;

  const savedCoreRef = useRef<GraduateProfile>(savedCore);
  savedCoreRef.current = savedCore;
  const coreDraftRef = useRef<GraduateProfile>(coreDraft);
  coreDraftRef.current = coreDraft;
  const salaryInputRef = useRef<string>(salaryInput);
  salaryInputRef.current = salaryInput;
  const extLoadedRef = useRef<boolean>(extLoaded);
  extLoadedRef.current = extLoaded;
  const savedExtRef = useRef<Required<ExtendedGraduateProfileFields>>(savedExt);
  savedExtRef.current = savedExt;
  const extDraftRef = useRef<Required<ExtendedGraduateProfileFields>>(extDraft);
  extDraftRef.current = extDraft;
  const cgpaInputRef = useRef<string>(cgpaInput);
  cgpaInputRef.current = cgpaInput;
  const cgpaScaleInputRef = useRef<string>(cgpaScaleInput);
  cgpaScaleInputRef.current = cgpaScaleInput;
  const savedRefsRef = useRef<ProfessionalReferenceEntry[]>(savedRefs);
  savedRefsRef.current = savedRefs;
  const refsDraftRef = useRef<ProfessionalReferenceEntry[]>(refsDraft);
  refsDraftRef.current = refsDraft;
  const structuredDraftStateRef = useRef<StructuredDraftState>(structuredDraftState);
  structuredDraftStateRef.current = structuredDraftState;
  const pendingSectionSwitchRef = useRef(pendingSectionSwitch);
  pendingSectionSwitchRef.current = pendingSectionSwitch;

  const sectionDialogRef = useRef<HTMLDivElement | null>(null);
  const sectionStayBtnRef = useRef<HTMLButtonElement | null>(null);
  const sectionRestoreFocusRef = useRef<boolean>(true);
  const lastSaveBlockInfoRef = useRef<EditorSaveBlockInfo | null>(null);

  const getLiveDirtySummary = useCallback(() => {
    return computeDirtyLayerSummary({
      savedCore: savedCoreRef.current,
      coreDraft: coreDraftRef.current,
      salaryInput: salaryInputRef.current,
      extLoaded: extLoadedRef.current,
      savedExt: savedExtRef.current,
      extDraft: extDraftRef.current,
      cgpaInput: cgpaInputRef.current,
      cgpaScaleInput: cgpaScaleInputRef.current,
      savedRefs: savedRefsRef.current,
      refsDraft: refsDraftRef.current,
      structuredDraftOpen: structuredDraftStateRef.current.open,
      structuredDraftDirty: structuredDraftStateRef.current.dirty,
    });
  }, []);

  const handleStructuredDraftStateChange = useCallback((state: StructuredDraftState) => {
    structuredDraftStateRef.current = state;
    setStructuredDraftState((prev) =>
      prev.open === state.open && prev.dirty === state.dirty ? prev : state
    );
    if (!state.open) {
      setUnfinishedSaveNotice('');
    }
  }, []);

  // --- Dirty computations (single source of truth shared with synchronous ref checks) ---
  const dirtySummary = useMemo(
    () =>
      computeDirtyLayerSummary({
        savedCore,
        coreDraft,
        salaryInput,
        extLoaded,
        savedExt,
        extDraft,
        cgpaInput,
        cgpaScaleInput,
        savedRefs,
        refsDraft,
        structuredDraftOpen: structuredDraftState.open,
        structuredDraftDirty: structuredDraftState.dirty,
      }),
    [
      savedCore,
      coreDraft,
      salaryInput,
      extLoaded,
      savedExt,
      extDraft,
      cgpaInput,
      cgpaScaleInput,
      savedRefs,
      refsDraft,
      structuredDraftState.open,
      structuredDraftState.dirty,
    ]
  );

  const {
    coreDirtyKeys,
    extDirtyKeys,
    coreDirty,
    extDirty,
    refsDirty,
    hasUnfinishedStructuredDraft,
    anyDirty,
  } = dirtySummary;

  useEffect(() => {
    onDirtyChange?.(anyDirty);
  }, [anyDirty, onDirtyChange]);

  useEffect(() => {
    onUnfinishedEntryChange?.(structuredDraftState.open);
  }, [structuredDraftState.open, onUnfinishedEntryChange]);

  useEffect(() => {
    onSectionDialogChange?.(Boolean(pendingSectionSwitch));
  }, [pendingSectionSwitch, onSectionDialogChange]);

  // Clear parent dirty flags if editor unmounts
  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
      onUnfinishedEntryChange?.(false);
      onSectionDialogChange?.(false);
    };
  }, [onDirtyChange, onUnfinishedEntryChange, onSectionDialogChange]);

  const dismissSectionSwitchDialog = useCallback(() => {
    sectionRestoreFocusRef.current = true;
    setPendingSectionSwitch(null);
  }, []);

  useModalFocusTrap({
    open: Boolean(pendingSectionSwitch),
    dialogRef: sectionDialogRef,
    initialFocusRef: sectionStayBtnRef,
    onDismiss: dismissSectionSwitchDialog,
    shouldRestoreFocusRef: sectionRestoreFocusRef,
  });

  // --- Fetch extended & private references cleanly ---
  const loadExtended = useCallback(async (graduateId: string, gen: number) => {
    const reqSeq = ++extLoadSeqRef.current;
    setExtLoading(true);
    setExtLoadError('');
    try {
      const data = await api.getGraduateExtended(graduateId);
      if (sessionGenRef.current !== gen || extLoadSeqRef.current !== reqSeq) return;
      const clean = extractExtendedFields(data);
      const nextCgpa = clean.cgpa !== null ? String(clean.cgpa) : '';
      const nextScale = clean.cgpa_scale !== null ? String(clean.cgpa_scale) : '';
      savedExtRef.current = clean;
      extDraftRef.current = cloneExtended(clean);
      cgpaInputRef.current = nextCgpa;
      cgpaScaleInputRef.current = nextScale;
      extLoadedRef.current = true;
      setSavedExt(clean);
      setExtDraft(cloneExtended(clean));
      setCgpaInput(nextCgpa);
      setCgpaScaleInput(nextScale);
      setExtLoaded(true);
      setExtLayerError(false);
    } catch (err) {
      if (sessionGenRef.current !== gen || extLoadSeqRef.current !== reqSeq) return;
      const loc = localeRef.current;
      setExtLoadError(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, loc)
          : TRANSLATIONS[loc].profileEditor.loadExtendedError
      );
      extLoadedRef.current = false;
      setExtLoaded(false);
    } finally {
      if (sessionGenRef.current === gen && extLoadSeqRef.current === reqSeq) {
        setExtLoading(false);
      }
    }
  }, []);

  const loadReferences = useCallback(async (graduateId: string, gen: number) => {
    const reqSeq = ++refsLoadSeqRef.current;
    setRefsLoading(true);
    setRefsLoadError('');
    try {
      const data = await api.getGraduateReferences(graduateId);
      if (sessionGenRef.current !== gen || refsLoadSeqRef.current !== reqSeq) return;
      const entries = Array.isArray(data.references) ? cloneReferences(data.references) : [];
      savedRefsRef.current = entries;
      refsDraftRef.current = cloneReferences(entries);
      setSavedRefs(entries);
      setRefsDraft(cloneReferences(entries));
    } catch (err) {
      if (sessionGenRef.current !== gen || refsLoadSeqRef.current !== reqSeq) return;
      const loc = localeRef.current;
      setRefsLoadError(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, loc)
          : TRANSLATIONS[loc].profileEditor.loadReferencesError
      );
    } finally {
      if (sessionGenRef.current === gen && refsLoadSeqRef.current === reqSeq) {
        setRefsLoading(false);
      }
    }
  }, []);

  // Full reset & load whenever identity or demo session changes
  useEffect(() => {
    const identityKey = `${profile.id}:${profile.user_id}:${sessionResetKey}`;
    lastResetKeyRef.current = identityKey;
    const gen = ++sessionGenRef.current;
    savingMainRef.current = false;
    savingRefsRef.current = false;

    // Clear all sensitive in-memory state immediately before loading
    const initialSalary =
      profile.expected_salary_rm !== null && profile.expected_salary_rm !== undefined
        ? String(profile.expected_salary_rm)
        : '';
    const emptyExt = createEmptyExtendedProfileFields();
    savedCoreRef.current = profile;
    coreDraftRef.current = profile;
    salaryInputRef.current = initialSalary;
    savedExtRef.current = emptyExt;
    extDraftRef.current = cloneExtended(emptyExt);
    cgpaInputRef.current = '';
    cgpaScaleInputRef.current = '';
    extLoadedRef.current = false;
    savedRefsRef.current = [];
    refsDraftRef.current = [];
    structuredDraftStateRef.current = { open: false, dirty: false };

    setSavedCore(profile);
    setCoreDraft(profile);
    setSalaryInput(initialSalary);
    setSavedExt(emptyExt);
    setExtDraft(cloneExtended(emptyExt));
    setCgpaInput('');
    setCgpaScaleInput('');
    setExtLoaded(false);
    setSavedRefs([]);
    setRefsDraft([]);
    setFieldErrors({});
    setSaveMainError('');
    setSaveMainSuccess('');
    setRefsSaveError('');
    setRefsSaveSuccess('');
    setCoreLayerError(false);
    setExtLayerError(false);
    setCrossSectionErrorTarget(null);
    setStructuredExternalErrors({});
    setStructuredDraftState({ open: false, dirty: false });
    setUnfinishedSaveNotice('');
    setPendingSectionSwitch(null);
    setDiscardSignal((n) => n + 1);
    setSavingMain(false);
    setRefsSaving(false);

    void loadExtended(profile.id, gen);
    void loadReferences(profile.id, gen);

    return () => {
      // Invalidate any in-flight responses on unmount / account change
      sessionGenRef.current += 1;
      savingMainRef.current = false;
      savingRefsRef.current = false;
    };
    // Intentionally NOT depending on `locale` so EN<->BM switching preserves unsaved edits!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, profile.user_id, sessionResetKey, loadExtended, loadReferences]);

  // Sync external core updates (e.g. Employment Status updated in Tab 3) without clobbering unsaved edits
  useEffect(() => {
    const identityKey = `${profile.id}:${profile.user_id}:${sessionResetKey}`;
    if (identityKey !== lastResetKeyRef.current) return;
    if (profile.updated_at === savedCoreRef.current.updated_at) return;

    const prevSaved = savedCoreRef.current;
    setCoreDraft((prevDraft) => {
      const merged: GraduateProfile = { ...prevDraft };
      for (const key of CORE_LEGACY_EDITABLE_KEYS) {
        if (stableEqual(prevDraft[key], prevSaved[key])) {
          (merged as unknown as Record<string, unknown>)[key] = profile[key];
        }
      }
      merged.completion_score = profile.completion_score;
      merged.updated_at = profile.updated_at;
      merged.employment_status_updated_at = profile.employment_status_updated_at;
      merged.employer_preview_consent = profile.employer_preview_consent;
      merged.account_consent = profile.account_consent;
      coreDraftRef.current = merged;
      return merged;
    });
    savedCoreRef.current = profile;
    setSavedCore(profile);
    if (
      (salaryInputRef.current.trim() === '' ? null : Number(salaryInputRef.current.trim())) ===
      (prevSaved.expected_salary_rm ?? null)
    ) {
      const nextSal =
        profile.expected_salary_rm !== null && profile.expected_salary_rm !== undefined
          ? String(profile.expected_salary_rm)
          : '';
      salaryInputRef.current = nextSal;
      setSalaryInput(nextSal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // --- Helpers for legacy unchanged string leniency ---
  const isLegacyUnchangedString = useCallback(
    (field: ProfileLengthFieldKey, rawValue: string): boolean => {
      const existingRaw = savedCore[field];
      if (typeof existingRaw !== 'string') return false;
      return rawValue.trim() === existingRaw.trim();
    },
    [savedCore]
  );

  // --- Field update helpers ---
  function updateCore<K extends keyof GraduateProfile>(key: K, value: GraduateProfile[K]) {
    setCoreDraft((prev) => {
      const next = { ...prev, [key]: value };
      coreDraftRef.current = next;
      return next;
    });
    setSaveMainError('');
    setSaveMainSuccess('');
    setCrossSectionErrorTarget(null);
    if (key in FIELD_META) {
      setFieldErrors((prev) => {
        if (!prev[key as ValidatedFieldKey]) return prev;
        const next = { ...prev };
        delete next[key as ValidatedFieldKey];
        return next;
      });
    }
    if (key === 'fyp_not_applicable' && value === true) {
      setFieldErrors((prev) => {
        if (!prev.fyp_title && !prev.fyp_summary) return prev;
        const next = { ...prev };
        delete next.fyp_title;
        delete next.fyp_summary;
        return next;
      });
    }
    if (key === 'internship_not_applicable' && value === true) {
      setFieldErrors((prev) => {
        if (!prev.internship_org && !prev.internship_role && !prev.internship_summary) return prev;
        const next = { ...prev };
        delete next.internship_org;
        delete next.internship_role;
        delete next.internship_summary;
        return next;
      });
    }
  }

  function updateExt<K extends keyof Required<ExtendedGraduateProfileFields>>(
    key: K,
    value: Required<ExtendedGraduateProfileFields>[K]
  ) {
    setExtDraft((prev) => {
      const next = { ...prev, [key]: value };
      extDraftRef.current = next;
      return next;
    });
    setSaveMainError('');
    setSaveMainSuccess('');
    setCrossSectionErrorTarget(null);
    if (key in FIELD_META) {
      setFieldErrors((prev) => {
        if (!prev[key as ValidatedFieldKey]) return prev;
        const next = { ...prev };
        delete next[key as ValidatedFieldKey];
        return next;
      });
    }
  }

  // --- Validation across Core & Extended layers ---
  function validateAllMainLayers(): Partial<Record<ValidatedFieldKey, string>> {
    const errs: Partial<Record<ValidatedFieldKey, string>> = {};

    // Core text fields (PDPA + max lengths + required full_name)
    if (!coreDraft.full_name.trim()) {
      errs.full_name = pe.errRequiredField;
    }

    const coreTextFields: Record<ProfileLengthFieldKey, string> = {
      full_name: coreDraft.full_name || '',
      phone: coreDraft.phone || '',
      institution: coreDraft.institution || '',
      faculty: coreDraft.faculty || '',
      programme: coreDraft.programme || '',
      career_summary: coreDraft.career_summary || '',
      fyp_title: coreDraft.fyp_not_applicable ? '' : coreDraft.fyp_title || '',
      fyp_summary: coreDraft.fyp_not_applicable ? '' : coreDraft.fyp_summary || '',
      internship_org: coreDraft.internship_not_applicable ? '' : coreDraft.internship_org || '',
      internship_role: coreDraft.internship_not_applicable ? '' : coreDraft.internship_role || '',
      internship_summary: coreDraft.internship_not_applicable
        ? ''
        : coreDraft.internship_summary || '',
      preferred_field: coreDraft.preferred_field || '',
      portfolio_url: coreDraft.portfolio_url || '',
    };

    for (const [field, val] of Object.entries(coreTextFields) as Array<
      [ProfileLengthFieldKey, string]
    >) {
      if (errs[field]) continue;
      if (findSensitiveIdField({ [field]: val })) {
        errs[field] = pe.errSensitiveIdBlocked;
      } else if (
        val.trim().length > PROFILE_FIELD_MAX_LENGTHS[field] &&
        !isLegacyUnchangedString(field, val)
      ) {
        errs[field] = interpolate(pe.errMaxLength, {
          max: PROFILE_FIELD_MAX_LENGTHS[field].toLocaleString('en-US'),
        });
      }
    }

    if (
      coreDraft.graduation_year !== null &&
      coreDraft.graduation_year !== undefined &&
      !isValidGraduationYear(coreDraft.graduation_year) &&
      coreDraft.graduation_year !== savedCore.graduation_year
    ) {
      errs.graduation_year = w.errGradYearRange;
    }

    if (!validateExpectedSalary(salaryInput).valid) {
      errs.expected_salary_rm = w.errExpectedSalary;
    }

    if (coreDraft.portfolio_url.trim()) {
      const check = validatePortfolioUrl(coreDraft.portfolio_url);
      if (!check.valid) {
        errs.portfolio_url = pe.errInvalidUrl;
      } else if (
        check.normalized.length > PROFILE_FIELD_MAX_LENGTHS.portfolio_url &&
        !isLegacyUnchangedString('portfolio_url', coreDraft.portfolio_url)
      ) {
        errs.portfolio_url = interpolate(pe.errMaxLength, {
          max: PROFILE_FIELD_MAX_LENGTHS.portfolio_url.toLocaleString('en-US'),
        });
      }
    }

    // Extended scalar fields (only validate if loaded)
    if (extLoaded) {
      if (extDraft.headline.trim().length > EXTENDED_FIELD_MAX_LENGTHS.headline) {
        errs.headline = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.headline });
      } else if (containsSensitiveIdData({ headline: extDraft.headline }).blocked) {
        errs.headline = pe.errSensitiveIdBlocked;
      }

      if (extDraft.current_location.trim().length > EXTENDED_FIELD_MAX_LENGTHS.current_location) {
        errs.current_location = interpolate(pe.errMaxLength, {
          max: EXTENDED_FIELD_MAX_LENGTHS.current_location,
        });
      } else if (containsSensitiveIdData({ current_location: extDraft.current_location }).blocked) {
        errs.current_location = pe.errSensitiveIdBlocked;
      }

      if (extDraft.expected_graduation_month !== null) {
        const ymCheck = validateYearMonth(
          extDraft.expected_graduation_month,
          'expected_graduation_month',
          'Expected graduation',
          false
        );
        if (!ymCheck.valid) {
          errs.expected_graduation_month = pe.errMonthIncomplete;
        }
      }

      // CGPA pair validation
      const parsedCgpa = parseOptionalNumberInput(cgpaInput);
      const parsedScale = parseOptionalNumberInput(cgpaScaleInput);
      if (parsedCgpa === 'invalid' || parsedScale === 'invalid') {
        errs.cgpa = pe.errCgpaInvalidNumber;
      } else if ((parsedCgpa === null) !== (parsedScale === null)) {
        errs.cgpa = pe.errCgpaPairRequired;
      } else if (parsedCgpa !== null && parsedScale !== null) {
        const cgpaCheck = validateCgpaPair(parsedCgpa, parsedScale);
        if (!cgpaCheck.valid) {
          errs.cgpa = localizeErrorMessage(cgpaCheck.error || pe.errCgpaRange, locale);
        }
      }

      // LinkedIn URL
      if (extDraft.linkedin_url.trim()) {
        const check = validatePortfolioUrl(extDraft.linkedin_url);
        if (!check.valid) {
          errs.linkedin_url = pe.errInvalidUrl;
        } else if (check.normalized.length > EXTENDED_FIELD_MAX_LENGTHS.linkedin_url) {
          errs.linkedin_url = interpolate(pe.errMaxLength, {
            max: EXTENDED_FIELD_MAX_LENGTHS.linkedin_url,
          });
        } else if (containsSensitiveIdData({ linkedin_url: extDraft.linkedin_url }).blocked) {
          errs.linkedin_url = pe.errSensitiveIdBlocked;
        }
      }

      // GitHub URL
      if (extDraft.github_url.trim()) {
        const check = validatePortfolioUrl(extDraft.github_url);
        if (!check.valid) {
          errs.github_url = pe.errInvalidUrl;
        } else if (check.normalized.length > EXTENDED_FIELD_MAX_LENGTHS.github_url) {
          errs.github_url = interpolate(pe.errMaxLength, {
            max: EXTENDED_FIELD_MAX_LENGTHS.github_url,
          });
        } else if (containsSensitiveIdData({ github_url: extDraft.github_url }).blocked) {
          errs.github_url = pe.errSensitiveIdBlocked;
        }
      }
    }

    return errs;
  }

  function buildDirtyLegacyPayloadFromRefs(
    dirtyKeys: (keyof GraduateProfile)[]
  ): Partial<GraduateProfile> {
    const payload: Partial<GraduateProfile> = {};
    const draft = coreDraftRef.current;
    const salRaw = salaryInputRef.current;
    for (const key of dirtyKeys) {
      if (key === 'expected_salary_rm') {
        payload.expected_salary_rm = salRaw.trim() === '' ? null : Number(salRaw.trim());
      } else {
        (payload as Record<string, unknown>)[key] = draft[key];
      }
    }
    return payload;
  }

  function buildDirtyExtendedPayloadFromRefs(
    dirtyKeys: (keyof Required<ExtendedGraduateProfileFields>)[]
  ): Partial<ExtendedGraduateProfileFields> {
    const payload: Partial<ExtendedGraduateProfileFields> = {};
    const draft = extDraftRef.current;
    let includeCgpaPair = false;
    for (const key of dirtyKeys) {
      if (key === 'cgpa' || key === 'cgpa_scale') {
        includeCgpaPair = true;
      } else {
        (payload as Record<string, unknown>)[key] = draft[key];
      }
    }
    if (includeCgpaPair) {
      const parsedCgpa = parseOptionalDecimalDraftInput(cgpaInputRef.current);
      const parsedScale = parseOptionalDecimalDraftInput(cgpaScaleInputRef.current);
      payload.cgpa = parsedCgpa === 'invalid' ? null : parsedCgpa;
      payload.cgpa_scale = parsedScale === 'invalid' ? null : parsedScale;
    }
    return payload;
  }

  // --- Server validation path mapper (VAL-5C-002) ---
  function applyServerFieldError(rawField: string | undefined, localizedMsg: string) {
    if (!rawField) return;
    const target = parseTrustedServerFieldPath(rawField);
    if (!target) return;

    if (target.kind === 'scalar') {
      if (target.fieldKey) {
        const key = target.fieldKey;
        setFieldErrors((prev) => ({ ...prev, [key]: localizedMsg }));
      }
      if (target.section !== activeSectionRef.current) {
        setCrossSectionErrorTarget({
          section: target.section,
          elementId: target.elementId,
          message: localizedMsg,
        });
      } else if (target.elementId) {
        window.setTimeout(() => focusFieldById(target.elementId), 60);
      }
      return;
    }

    const triggerId = ++externalErrorSeqRef.current;
    setStructuredExternalErrors((prev) => ({
      ...prev,
      [target.arrayKey]: {
        triggerId,
        index: target.index,
        field: target.subField,
        message: localizedMsg,
      },
    }));

    if (target.section !== activeSectionRef.current) {
      setCrossSectionErrorTarget({
        section: target.section,
        elementId: '',
        message: localizedMsg,
      });
    }
  }

  interface LayerSaveResult {
    requestsSucceeded: boolean;
    preservedNewerEdits: boolean;
    sessionValid: boolean;
  }

  async function handleSaveMain(e?: React.FormEvent): Promise<LayerSaveResult> {
    if (e) e.preventDefault();
    if (savingMainRef.current) {
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }

    setSaveMainError('');
    setSaveMainSuccess('');
    setCrossSectionErrorTarget(null);
    setUnfinishedSaveNotice('');

    // UX-5C-001: Block silent ignore of an open unfinished structured entry
    if (activeSectionRef.current !== 'references' && structuredDraftStateRef.current.open) {
      const formId = SECTION_FORM_ID_MAP[activeSectionRef.current];
      setUnfinishedSaveNotice(pe.unfinishedEntrySaveBlocked);
      lastSaveBlockInfoRef.current = {
        kind: 'unfinished_entry',
        message: pe.navGuardFinishEntryFirst,
        section: activeSectionRef.current,
        elementId: formId,
      };
      if (formId) focusFieldById(formId);
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }

    const liveBefore = getLiveDirtySummary();
    if (!liveBefore.coreDirty && !liveBefore.extDirty) {
      setSaveMainSuccess(pe.noChangesToSave);
      return { requestsSucceeded: true, preservedNewerEdits: false, sessionValid: true };
    }

    const nextErrs = validateAllMainLayers();
    const orderedKeys = Object.keys(FIELD_META) as ValidatedFieldKey[];
    const firstInvalid = orderedKeys.find((k) => Boolean(nextErrs[k]));
    if (firstInvalid) {
      setFieldErrors(nextErrs);
      const target = FIELD_META[firstInvalid];
      const msg = nextErrs[firstInvalid] || pe.errRequiredField;
      lastSaveBlockInfoRef.current = {
        kind: 'validation',
        message: msg,
        section: target.section,
        elementId: target.elementId,
      };
      if (target.section !== activeSectionRef.current) {
        setCrossSectionErrorTarget({
          section: target.section,
          elementId: target.elementId,
          message: msg,
        });
      } else {
        focusFieldById(target.elementId);
      }
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }

    // Check core array fields for PDPA MyKad patterns
    const coreArrayPdpa = containsSensitiveIdData({
      technical_skills: coreDraftRef.current.technical_skills,
      practical_skills: coreDraftRef.current.practical_skills,
      soft_skills: coreDraftRef.current.soft_skills,
      certifications: coreDraftRef.current.certifications,
    });
    if (coreArrayPdpa.blocked) {
      setSaveMainError(pe.errSensitiveIdBlocked);
      lastSaveBlockInfoRef.current = {
        kind: 'validation',
        message: pe.errSensitiveIdBlocked,
        section: 'skills',
        elementId: 'prof-tech-skills',
      };
      if (activeSectionRef.current !== 'skills') {
        setCrossSectionErrorTarget({
          section: 'skills',
          elementId: 'prof-tech-skills',
          message: pe.errSensitiveIdBlocked,
        });
      }
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }

    setFieldErrors({});
    setStructuredExternalErrors((prev) =>
      prev.professional_references ? { professional_references: prev.professional_references } : {}
    );

    const gen = sessionGenRef.current;
    const submittedCore: GraduateProfile = { ...coreDraftRef.current };
    const submittedSalaryInput = salaryInputRef.current;
    const submittedExt = cloneExtended(extDraftRef.current);
    const submittedCgpaInput = cgpaInputRef.current;
    const submittedCgpaScaleInput = cgpaScaleInputRef.current;

    const legacyDelta = liveBefore.coreDirty
      ? buildDirtyLegacyPayloadFromRefs(liveBefore.coreDirtyKeys)
      : null;
    const extDelta = liveBefore.extDirty
      ? buildDirtyExtendedPayloadFromRefs(liveBefore.extDirtyKeys)
      : null;

    savingMainRef.current = true;
    setSavingMain(true);

    let coreSucceeded = false;
    let extSucceeded = false;
    let coreErrMsg = '';
    let extErrMsg = '';
    let preservedAnyNewerEdits = false;

    try {
      if (legacyDelta) {
        try {
          const saved = await api.patchGraduate(profile.id, legacyDelta);
          if (sessionGenRef.current !== gen) {
            return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
          }
          const reconciled = reconcileCoreDraftAfterSave({
            currentDraft: coreDraftRef.current,
            currentSalaryInput: salaryInputRef.current,
            submittedCore,
            submittedSalaryInput,
            savedFromServer: saved,
          });
          savedCoreRef.current = saved;
          coreDraftRef.current = reconciled.nextDraft;
          salaryInputRef.current = reconciled.nextSalaryInput;
          setSavedCore(saved);
          setCoreDraft(reconciled.nextDraft);
          setSalaryInput(reconciled.nextSalaryInput);
          preservedAnyNewerEdits = preservedAnyNewerEdits || reconciled.preservedNewerEdits;
          onProfileUpdated(saved);
          setCoreLayerError(false);
          coreSucceeded = true;
        } catch (err) {
          if (sessionGenRef.current !== gen) {
            return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
          }
          setCoreLayerError(true);
          const loc = localeRef.current;
          coreErrMsg =
            err instanceof ApiError ? localizeErrorMessage(err.message, loc) : g.profileSaveErr;
          if (err instanceof ApiError && err.field) {
            applyServerFieldError(err.field, coreErrMsg);
          }
          lastSaveBlockInfoRef.current = {
            kind: 'save_failed',
            message: coreErrMsg,
            expired: err instanceof ApiError && err.status === 401,
          };
        }
      }

      if (extDelta) {
        try {
          const savedExtRes = await api.patchGraduateExtended(profile.id, extDelta);
          if (sessionGenRef.current !== gen) {
            return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
          }
          const clean = extractExtendedFields(savedExtRes);
          const reconciled = reconcileExtendedDraftAfterSave({
            currentDraft: extDraftRef.current,
            currentCgpaInput: cgpaInputRef.current,
            currentScaleInput: cgpaScaleInputRef.current,
            submittedExt,
            submittedCgpaInput,
            submittedScaleInput: submittedCgpaScaleInput,
            savedFromServer: clean,
          });
          const clonedNextExt = cloneExtended(reconciled.nextDraft);
          savedExtRef.current = clean;
          extDraftRef.current = clonedNextExt;
          cgpaInputRef.current = reconciled.nextCgpaInput;
          cgpaScaleInputRef.current = reconciled.nextScaleInput;
          setSavedExt(clean);
          setExtDraft(clonedNextExt);
          setCgpaInput(reconciled.nextCgpaInput);
          setCgpaScaleInput(reconciled.nextScaleInput);
          preservedAnyNewerEdits = preservedAnyNewerEdits || reconciled.preservedNewerEdits;
          setExtLayerError(false);
          extSucceeded = true;
        } catch (err) {
          if (sessionGenRef.current !== gen) {
            return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
          }
          setExtLayerError(true);
          const loc = localeRef.current;
          extErrMsg =
            err instanceof ApiError ? localizeErrorMessage(err.message, loc) : g.profileSaveErr;
          if (err instanceof ApiError && err.field) {
            applyServerFieldError(err.field, extErrMsg);
          }
          lastSaveBlockInfoRef.current = {
            kind: 'save_failed',
            message: extErrMsg,
            expired: err instanceof ApiError && err.status === 401,
          };
        }
      }

      if (sessionGenRef.current !== gen) {
        return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
      }

      const activePe = TRANSLATIONS[localeRef.current].profileEditor;
      const newerSuffix = preservedAnyNewerEdits ? ` ${activePe.savePreservedNewerEdits}` : '';

      // Honest per-layer outcome reporting (never claims atomicity across two requests)
      if (legacyDelta && extDelta) {
        if (coreSucceeded && extSucceeded) {
          setSaveMainSuccess(`${activePe.saveBothSuccess}${newerSuffix}`.trim());
        } else if (coreSucceeded && !extSucceeded) {
          setSaveMainSuccess(`${activePe.saveCoreSuccess}${newerSuffix}`.trim());
          setSaveMainError(`${activePe.savePartialCoreOkExtFail} ${extErrMsg}`.trim());
        } else if (!coreSucceeded && extSucceeded) {
          setSaveMainSuccess(`${activePe.saveExtendedSuccess}${newerSuffix}`.trim());
          setSaveMainError(`${activePe.savePartialExtOkCoreFail} ${coreErrMsg}`.trim());
        } else {
          setSaveMainError([coreErrMsg, extErrMsg].filter(Boolean).join(' '));
        }
      } else if (legacyDelta) {
        if (coreSucceeded) {
          setSaveMainSuccess(`${activePe.saveCoreSuccess}${newerSuffix}`.trim());
        } else {
          setSaveMainError(coreErrMsg);
        }
      } else if (extDelta) {
        if (extSucceeded) {
          setSaveMainSuccess(`${activePe.saveExtendedSuccess}${newerSuffix}`.trim());
        } else {
          setSaveMainError(extErrMsg);
        }
      }

      const liveAfter = getLiveDirtySummary();
      onDirtyChange?.(liveAfter.anyDirty);

      return {
        requestsSucceeded: (!legacyDelta || coreSucceeded) && (!extDelta || extSucceeded),
        preservedNewerEdits: preservedAnyNewerEdits,
        sessionValid: true,
      };
    } finally {
      savingMainRef.current = false;
      if (sessionGenRef.current === gen) {
        setSavingMain(false);
      }
    }
  }

  function handleDiscardMain() {
    const cleanSalary =
      savedCoreRef.current.expected_salary_rm !== null &&
      savedCoreRef.current.expected_salary_rm !== undefined
        ? String(savedCoreRef.current.expected_salary_rm)
        : '';
    const cleanExt = cloneExtended(savedExtRef.current);
    const cleanCgpa = savedExtRef.current.cgpa !== null ? String(savedExtRef.current.cgpa) : '';
    const cleanScale =
      savedExtRef.current.cgpa_scale !== null ? String(savedExtRef.current.cgpa_scale) : '';

    coreDraftRef.current = savedCoreRef.current;
    salaryInputRef.current = cleanSalary;
    extDraftRef.current = cleanExt;
    cgpaInputRef.current = cleanCgpa;
    cgpaScaleInputRef.current = cleanScale;

    setCoreDraft(savedCoreRef.current);
    setSalaryInput(cleanSalary);
    setExtDraft(cleanExt);
    setCgpaInput(cleanCgpa);
    setCgpaScaleInput(cleanScale);
    setFieldErrors({});
    setSaveMainError('');
    setSaveMainSuccess('');
    setCoreLayerError(false);
    setExtLayerError(false);
    setCrossSectionErrorTarget(null);
    setUnfinishedSaveNotice('');
    setStructuredExternalErrors((prev) =>
      prev.professional_references ? { professional_references: prev.professional_references } : {}
    );
    if (activeSectionRef.current !== 'references') {
      structuredDraftStateRef.current = { open: false, dirty: false };
      setDiscardSignal((n) => n + 1);
      setStructuredDraftState({ open: false, dirty: false });
    }
    onDirtyChange?.(getLiveDirtySummary().anyDirty);
  }

  // --- Dedicated Section 9 Private References Save & Discard ---
  async function handleSaveReferences(): Promise<LayerSaveResult> {
    if (savingRefsRef.current) {
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }
    setRefsSaveError('');
    setRefsSaveSuccess('');
    setUnfinishedSaveNotice('');

    // UX-5C-001: Block silent ignore of an open unfinished referee entry
    if (activeSectionRef.current === 'references' && structuredDraftStateRef.current.open) {
      setUnfinishedSaveNotice(pe.unfinishedEntrySaveBlocked);
      focusFieldById('ref-entry-form');
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    }

    setStructuredExternalErrors((prev) => {
      if (!prev.professional_references) return prev;
      const next = { ...prev };
      delete next.professional_references;
      return next;
    });

    const gen = sessionGenRef.current;
    const submittedRefs = cloneReferences(refsDraftRef.current);

    savingRefsRef.current = true;
    setRefsSaving(true);
    try {
      const res = await api.patchGraduateReferences(profile.id, submittedRefs);
      if (sessionGenRef.current !== gen) {
        return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
      }
      const savedList = Array.isArray(res.references) ? cloneReferences(res.references) : [];
      const reconciled = reconcileReferencesDraftAfterSave({
        currentDraft: refsDraftRef.current,
        submittedRefs,
        savedFromServer: savedList,
      });
      savedRefsRef.current = savedList;
      refsDraftRef.current = reconciled.nextDraft;
      setSavedRefs(savedList);
      setRefsDraft(reconciled.nextDraft);
      const activePe = TRANSLATIONS[localeRef.current].profileEditor;
      setRefsSaveSuccess(
        reconciled.preservedNewerEdits
          ? `${activePe.saveReferencesSuccess} ${activePe.savePreservedNewerEdits}`
          : activePe.saveReferencesSuccess
      );
      const liveAfter = getLiveDirtySummary();
      onDirtyChange?.(liveAfter.anyDirty);
      return {
        requestsSucceeded: true,
        preservedNewerEdits: reconciled.preservedNewerEdits,
        sessionValid: true,
      };
    } catch (err) {
      if (sessionGenRef.current !== gen) {
        return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: false };
      }
      const loc = localeRef.current;
      const msg =
        err instanceof ApiError ? localizeErrorMessage(err.message, loc) : g.profileSaveErr;
      setRefsSaveError(msg);
      if (err instanceof ApiError && err.field) {
        applyServerFieldError(err.field, msg);
      }
      lastSaveBlockInfoRef.current = {
        kind: 'save_failed',
        message: msg,
        section: 'references',
        expired: err instanceof ApiError && err.status === 401,
      };
      return { requestsSucceeded: false, preservedNewerEdits: false, sessionValid: true };
    } finally {
      savingRefsRef.current = false;
      if (sessionGenRef.current === gen) {
        setRefsSaving(false);
      }
    }
  }

  function handleDiscardReferences() {
    const cleanRefs = cloneReferences(savedRefsRef.current);
    refsDraftRef.current = cleanRefs;
    setRefsDraft(cleanRefs);
    setRefsSaveError('');
    setRefsSaveSuccess('');
    setUnfinishedSaveNotice('');
    setStructuredExternalErrors((prev) => {
      if (!prev.professional_references) return prev;
      const next = { ...prev };
      delete next.professional_references;
      return next;
    });
    if (activeSectionRef.current === 'references') {
      structuredDraftStateRef.current = { open: false, dirty: false };
      setDiscardSignal((n) => n + 1);
      setStructuredDraftState({ open: false, dirty: false });
    }
    onDirtyChange?.(getLiveDirtySummary().anyDirty);
  }

  // Expose imperative handle to GraduatePortal for Save & Continue, Discard, and Unified Section Guard
  const latestActionsRef = useRef({
    handleSaveMain,
    handleSaveReferences,
    handleDiscardMain,
    handleDiscardReferences,
    goToSection,
  });
  latestActionsRef.current = {
    handleSaveMain,
    handleSaveReferences,
    handleDiscardMain,
    handleDiscardReferences,
    goToSection,
  };

  useEffect(() => {
    if (!editorHandleRef) return;
    editorHandleRef.current = {
      saveAllDirty: async (): Promise<SaveAndContinueOutcome> => {
        const startGen = sessionGenRef.current;
        lastSaveBlockInfoRef.current = null;

        // Prevent duplicate / overlapping saves across Core, Extended & Private References
        if (savingMainRef.current || savingRefsRef.current) {
          const live = getLiveDirtySummary();
          lastSaveBlockInfoRef.current = { kind: 'busy' };
          return {
            canNavigate: false,
            reason: 'busy',
            preservedNewerEdits: false,
            remainingDirtyLayers: live.dirtyLayers,
          };
        }

        const initialDirty = getLiveDirtySummary();
        if (initialDirty.unfinishedEntryOpen) {
          const formId = SECTION_FORM_ID_MAP[activeSectionRef.current];
          setUnfinishedSaveNotice(
            TRANSLATIONS[localeRef.current].profileEditor.unfinishedEntrySaveBlocked
          );
          lastSaveBlockInfoRef.current = {
            kind: 'unfinished_entry',
            message: TRANSLATIONS[localeRef.current].profileEditor.navGuardFinishEntryFirst,
            section: activeSectionRef.current,
            elementId: formId,
          };
          if (formId) focusFieldById(formId);
          return {
            canNavigate: false,
            reason: 'unfinished_entry',
            preservedNewerEdits: false,
            remainingDirtyLayers: initialDirty.dirtyLayers,
          };
        }

        let allRequestsSucceeded = true;
        let anyPreservedNewerEdits = false;
        let sessionStillValid = true;

        if (initialDirty.coreDirty || initialDirty.extDirty) {
          const mainRes = await latestActionsRef.current.handleSaveMain();
          if (sessionGenRef.current !== startGen || !mainRes.sessionValid) {
            sessionStillValid = false;
          } else {
            if (!mainRes.requestsSucceeded) allRequestsSucceeded = false;
            if (mainRes.preservedNewerEdits) anyPreservedNewerEdits = true;
          }
        }

        // Re-check live dirty summary AFTER awaiting Core/Extended (never rely on stale pre-save state)
        const afterMainDirty = getLiveDirtySummary();
        if (
          sessionStillValid &&
          allRequestsSucceeded &&
          !afterMainDirty.unfinishedEntryOpen &&
          afterMainDirty.refsDirty
        ) {
          const refsRes = await latestActionsRef.current.handleSaveReferences();
          if (sessionGenRef.current !== startGen || !refsRes.sessionValid) {
            sessionStillValid = false;
          } else {
            if (!refsRes.requestsSucceeded) allRequestsSucceeded = false;
            if (refsRes.preservedNewerEdits) anyPreservedNewerEdits = true;
          }
        }

        const finalSessionValid = sessionStillValid && sessionGenRef.current === startGen;
        const finalDirty = getLiveDirtySummary();

        const outcome = evaluateSaveAndContinueOutcome({
          sessionValid: finalSessionValid,
          requestsSucceeded: allRequestsSucceeded,
          preservedNewerEdits: anyPreservedNewerEdits,
          remainingDirty: finalDirty,
        });

        if (finalSessionValid) {
          // Reflect live dirty state accurately—never forcibly clear dirty flags when edits remain
          onDirtyChange?.(finalDirty.anyDirty);
          onUnfinishedEntryChange?.(finalDirty.unfinishedEntryOpen);

          if (
            !outcome.canNavigate &&
            (outcome.reason === 'newer_edits_remain' || outcome.reason === 'dirty_layers_remain')
          ) {
            const msg = TRANSLATIONS[localeRef.current].profileEditor.navGuardNewerEditsRemain;
            lastSaveBlockInfoRef.current = {
              kind: 'newer_edits',
              message: msg,
              section: activeSectionRef.current,
            };
            if (activeSectionRef.current === 'references') {
              setRefsSaveSuccess(msg);
            } else {
              setSaveMainSuccess(msg);
            }
          }
        } else {
          lastSaveBlockInfoRef.current = { kind: 'session_invalidated' };
        }

        return outcome;
      },
      discardAllDirty: () => {
        if (savingMainRef.current || savingRefsRef.current) return;
        lastSaveBlockInfoRef.current = null;
        const actions = latestActionsRef.current;
        actions.handleDiscardMain();
        actions.handleDiscardReferences();
        structuredDraftStateRef.current = { open: false, dirty: false };
        setDiscardSignal((n) => n + 1);
        setStructuredDraftState({ open: false, dirty: false });
        setPendingSectionSwitch(null);
        onDirtyChange?.(false);
        onUnfinishedEntryChange?.(false);
      },
      hasUnfinishedEntry: () => structuredDraftStateRef.current.open,
      hasUnsavedChanges: () => getLiveDirtySummary().anyDirty,
      requestSectionChange: (nextSection, focusElId) =>
        latestActionsRef.current.goToSection(nextSection, focusElId),
      hasOpenSectionDialog: () => Boolean(pendingSectionSwitchRef.current),
      getLastSaveBlockInfo: () => lastSaveBlockInfoRef.current,
      focusBlockedTarget: () => {
        if (structuredDraftStateRef.current.open) {
          const formId = SECTION_FORM_ID_MAP[activeSectionRef.current];
          if (formId) focusFieldById(formId);
          return;
        }
        const info = lastSaveBlockInfoRef.current;
        if (!info) return;
        if (info.section && info.section !== activeSectionRef.current) {
          latestActionsRef.current.goToSection(info.section, info.elementId);
          return;
        }
        if (info.elementId) {
          focusFieldById(info.elementId);
        }
      },
    };
    return () => {
      if (editorHandleRef) {
        editorHandleRef.current = null;
      }
    };
  }, [editorHandleRef, getLiveDirtySummary, onDirtyChange, onUnfinishedEntryChange]);

  // --- Section metadata & dirty badges ---
  const sectionDirtyMap: Record<ProfileEditorSectionId, boolean> = useMemo(() => {
    const hasCoreKey = (keys: (keyof GraduateProfile)[]) =>
      keys.some((k) => coreDirtyKeys.includes(k));
    const hasExtKey = (keys: (keyof Required<ExtendedGraduateProfileFields>)[]) =>
      keys.some((k) => extDirtyKeys.includes(k));
    const isUnfinishedHere = (sec: ProfileEditorSectionId) =>
      activeSection === sec && hasUnfinishedStructuredDraft;

    return {
      personal:
        hasCoreKey(['full_name', 'phone', 'career_summary']) ||
        hasExtKey(['headline', 'current_location']),
      academic:
        hasCoreKey([
          'institution',
          'faculty',
          'qualification_level',
          'programme',
          'graduation_year',
          'transcript_status',
        ]) ||
        hasExtKey([
          'academic_stage',
          'expected_graduation_month',
          'cgpa',
          'cgpa_scale',
          'additional_education',
        ]) ||
        isUnfinishedHere('academic'),
      preferences:
        hasCoreKey([
          'employment_status',
          'preferred_field',
          'preferred_location',
          'availability',
          'experience_years',
          'expected_salary_rm',
        ]) || hasExtKey(['opportunity_preference']),
      work:
        hasCoreKey([
          'internship_not_applicable',
          'internship_org',
          'internship_role',
          'internship_summary',
        ]) ||
        hasExtKey(['work_experiences']) ||
        isUnfinishedHere('work'),
      projects:
        hasCoreKey(['fyp_not_applicable', 'fyp_title', 'fyp_summary']) ||
        hasExtKey(['projects']) ||
        isUnfinishedHere('projects'),
      activities: hasExtKey(['activities_awards']) || isUnfinishedHere('activities'),
      skills:
        hasCoreKey([
          'technical_skills',
          'practical_skills',
          'soft_skills',
          'languages',
          'certifications',
        ]) ||
        hasExtKey(['detailed_certifications']) ||
        isUnfinishedHere('skills'),
      links:
        hasCoreKey(['portfolio_url']) ||
        hasExtKey(['linkedin_url', 'github_url', 'other_links']) ||
        isUnfinishedHere('links'),
      references: refsDirty || isUnfinishedHere('references'),
    };
  }, [coreDirtyKeys, extDirtyKeys, refsDirty, activeSection, hasUnfinishedStructuredDraft]);

  const sectionsMeta: Array<{
    id: ProfileEditorSectionId;
    num: number;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    isPrivate?: boolean;
  }> = [
    {
      id: 'personal',
      num: 1,
      title: pe.secPersonalTitle,
      desc: pe.secPersonalDesc,
      icon: User,
    },
    {
      id: 'academic',
      num: 2,
      title: pe.secAcademicTitle,
      desc: pe.secAcademicDesc,
      icon: GraduationCap,
    },
    {
      id: 'preferences',
      num: 3,
      title: pe.secPreferencesTitle,
      desc: pe.secPreferencesDesc,
      icon: Compass,
    },
    {
      id: 'work',
      num: 4,
      title: pe.secWorkTitle,
      desc: pe.secWorkDesc,
      icon: Briefcase,
    },
    {
      id: 'projects',
      num: 5,
      title: pe.secProjectsTitle,
      desc: pe.secProjectsDesc,
      icon: FolderGit2,
    },
    {
      id: 'activities',
      num: 6,
      title: pe.secActivitiesTitle,
      desc: pe.secActivitiesDesc,
      icon: Award,
    },
    {
      id: 'skills',
      num: 7,
      title: pe.secSkillsTitle,
      desc: pe.secSkillsDesc,
      icon: Wrench,
    },
    {
      id: 'links',
      num: 8,
      title: pe.secLinksTitle,
      desc: pe.secLinksDesc,
      icon: Link2,
    },
    {
      id: 'references',
      num: 9,
      title: pe.secReferencesTitle,
      desc: pe.secReferencesDesc,
      icon: Lock,
      isPrivate: true,
    },
  ];

  const currentIdx = PROFILE_EDITOR_SECTION_ORDER.indexOf(activeSection);
  const currentMeta = sectionsMeta[currentIdx] || sectionsMeta[0];
  const isReferencesSection = activeSection === 'references';
  const isActiveStudentStage =
    extDraft.academic_stage === 'active_student' ||
    extDraft.academic_stage === 'final_year_student';

  function performSectionSwitch(next: ProfileEditorSectionId, focusElId?: string) {
    setUnfinishedSaveNotice('');
    setPendingSectionSwitch(null);
    onSectionChange(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (focusElId) {
      window.setTimeout(() => focusFieldById(focusElId), 80);
    }
  }

  function goToSection(next: ProfileEditorSectionId, focusElId?: string): boolean {
    if (savingMainRef.current || savingRefsRef.current) {
      return false;
    }
    if (next === activeSectionRef.current) {
      if (focusElId) focusFieldById(focusElId);
      return true;
    }
    if (structuredDraftStateRef.current.open && structuredDraftStateRef.current.dirty) {
      sectionRestoreFocusRef.current = true;
      setPendingSectionSwitch({ next, focusElId });
      return false;
    }
    performSectionSwitch(next, focusElId);
    return true;
  }

  function renderLayerIndicator(label: string, dirty: boolean, hasError: boolean) {
    const statusText = hasError
      ? pe.layerStatusError
      : dirty
        ? pe.layerStatusUnsaved
        : pe.layerStatusSaved;
    const toneClass = hasError
      ? 'text-[#C24141]'
      : dirty
        ? 'text-[#B45309]'
        : 'text-[#008278]';

    return (
      <span className="inline-flex items-center gap-1.5 text-xs">
        <span className="font-medium text-[#607080]">{label}:</span>
        <span className={`font-semibold ${toneClass}`}>{statusText}</span>
      </span>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#008278]">{pe.editorKicker}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0D2942]">
            {g.profileTitle}
          </h1>
          <p className="mt-1 text-sm text-[#607080] max-w-2xl">{pe.editorSubtitle}</p>
        </div>

        {!isReferencesSection && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(coreDirty || extDirty || hasUnfinishedStructuredDraft) && (
              <button
                type="button"
                onClick={handleDiscardMain}
                disabled={savingMain}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#F5F7FA] disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{pe.cancelSectionBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSaveMain()}
              disabled={savingMain}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
            >
              {savingMain && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{savingMain ? pe.savingSectionBtn : pe.saveSectionBtn}</span>
            </button>
          </div>
        )}
      </div>

      {/* Per-layer Save Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-xl border border-[#DFE5EB] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-[#0D2942]">
            {pe.layerStatusLabel}
          </span>
          {renderLayerIndicator(pe.layerCoreLabel, coreDirty, coreLayerError)}
          {renderLayerIndicator(
            pe.layerExtendedLabel,
            extDirty || (!isReferencesSection && hasUnfinishedStructuredDraft),
            extLayerError || Boolean(extLoadError)
          )}
          {renderLayerIndicator(
            pe.layerReferencesLabel,
            refsDirty || (isReferencesSection && hasUnfinishedStructuredDraft),
            Boolean(refsSaveError) || Boolean(refsLoadError)
          )}
        </div>
        {anyDirty && (
          <span className="text-xs font-medium text-[#B45309]">{pe.unsavedChangesNotice}</span>
        )}
      </div>

      {/* Mobile Compact Section Switcher (< lg) */}
      <div className="lg:hidden rounded-2xl border border-[#DFE5EB] bg-white p-3.5">
        <label
          htmlFor="mobile-profile-section-select"
          className="block text-xs font-semibold uppercase tracking-wide text-[#607080]"
        >
          {pe.mobileSectionLabel}
        </label>
        <select
          id="mobile-profile-section-select"
          value={activeSection}
          onChange={(e) => goToSection(e.target.value as ProfileEditorSectionId)}
          className="mt-1.5 min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base font-semibold text-[#0D2942]"
        >
          {sectionsMeta.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.num}. {sec.title}
              {sectionDirtyMap[sec.id] ? ` (${pe.unsavedBadge})` : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Main Responsive 2-Column Editor Layout */}
      <div className="grid gap-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start">
        {/* Desktop Left Section Navigation */}
        <nav
          aria-label={pe.sectionNavAria}
          className="hidden lg:block lg:sticky lg:top-6 rounded-2xl border border-[#DFE5EB] bg-white p-2.5 space-y-1"
        >
          {sectionsMeta.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            const dirty = sectionDirtyMap[sec.id];
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => goToSection(sec.id)}
                aria-current={active ? 'step' : undefined}
                className={`flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0D2942] text-white'
                    : 'text-[#475569] hover:bg-[#F5F7FA] hover:text-[#0D2942]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#FFBF24]'
                        : sec.isPrivate
                          ? 'text-[#008278]'
                          : 'text-[#607080]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {sec.num}. {sec.title}
                  </span>
                </span>
                {dirty && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      active ? 'bg-[#FFBF24]' : 'bg-[#D97706]'
                    }`}
                    title={pe.unsavedBadge}
                    aria-label={pe.unsavedBadge}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Section Panel */}
        <div className="min-w-0 space-y-5">
          {/* Extended profile load error / loading banners (sections 1–8) */}
          {!isReferencesSection && extLoading && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#DFE5EB] bg-white px-4 py-3 text-sm text-[#607080]">
              <Loader2 className="h-4 w-4 animate-spin text-[#008278]" aria-hidden="true" />
              <span>{pe.loadingExtended}</span>
            </div>
          )}
          {!isReferencesSection && extLoadError && (
            <ErrorAlert
              message={extLoadError}
              locale={locale}
              onRetry={() => {
                void loadExtended(profile.id, sessionGenRef.current);
              }}
            />
          )}

          {/* Cross-section validation jump alert */}
          {!isReferencesSection && crossSectionErrorTarget && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C24141]" aria-hidden="true" />
                <div className="text-sm text-[#7F1D1D]">
                  <p className="font-semibold">{pe.crossSectionErrorTitle}</p>
                  <p className="mt-0.5">{crossSectionErrorTarget.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = crossSectionErrorTarget;
                  setCrossSectionErrorTarget(null);
                  goToSection(target.section, target.elementId);
                }}
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-[#C24141] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
              >
                {pe.jumpToSectionBtn}
              </button>
            </div>
          )}

          {/* Main save feedback (Sections 1–8) */}
          {!isReferencesSection && saveMainError && (
            <ErrorAlert
              message={saveMainError}
              locale={locale}
              onDismiss={() => setSaveMainError('')}
              onRetry={() => handleSaveMain()}
            />
          )}
          {!isReferencesSection && saveMainSuccess && (
            <SuccessBanner
              message={saveMainSuccess}
              locale={locale}
              onDismiss={() => setSaveMainSuccess('')}
            />
          )}

          {/* Section Heading Banner */}
          <div className="rounded-2xl border border-[#DFE5EB] bg-white px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#008278]">
                {currentMeta.num} / {sectionsMeta.length}
                {currentMeta.isPrivate ? ` · ${pe.privateOwnerBadge}` : ''}
              </p>
              {sectionDirtyMap[activeSection] && (
                <span className="text-xs font-semibold text-[#B45309]">{pe.unsavedBadge}</span>
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#0D2942]">{currentMeta.title}</h2>
            <p className="mt-1 text-sm text-[#607080]">{currentMeta.desc}</p>
          </div>

          {/* ============================================================== */}
          {/* SECTION 1: PERSONAL INFORMATION                                */}
          {/* ============================================================== */}
          {activeSection === 'personal' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="prof-name" className="block text-sm font-semibold text-[#102536]">
                      {w.fullNameLabel} <span className="text-[#C24141]">*</span>
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      aria-invalid={Boolean(fieldErrors.full_name) || undefined}
                      aria-describedby={fieldErrors.full_name ? 'prof-name-error' : undefined}
                      value={coreDraft.full_name}
                      onChange={(e) => updateCore('full_name', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.full_name ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-name-error" message={fieldErrors.full_name} />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-email-readonly"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.registeredEmailLabel}
                    </label>
                    <input
                      id="prof-email-readonly"
                      type="email"
                      value={accountEmail}
                      readOnly
                      aria-readonly="true"
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DFE5EB] bg-[#F5F7FA] px-3.5 py-2.5 text-base text-[#607080]"
                    />
                    <p className="mt-1 text-xs text-[#607080]">{pe.registeredEmailHint}</p>
                  </div>

                  <div>
                    <label htmlFor="prof-phone" className="block text-sm font-semibold text-[#102536]">
                      {g.phoneOptional}
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      aria-invalid={Boolean(fieldErrors.phone) || undefined}
                      aria-describedby={fieldErrors.phone ? 'prof-phone-error' : undefined}
                      value={coreDraft.phone}
                      onChange={(e) => updateCore('phone', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.phone ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-phone-error" message={fieldErrors.phone} />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-current-location"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.currentLocationLabel}{' '}
                      <span className="font-normal text-[#607080]">({pe.optionalBadge})</span>
                    </label>
                    <input
                      id="prof-current-location"
                      type="text"
                      disabled={!extLoaded}
                      maxLength={EXTENDED_FIELD_MAX_LENGTHS.current_location + 10}
                      aria-invalid={Boolean(fieldErrors.current_location) || undefined}
                      aria-describedby={
                        fieldErrors.current_location
                          ? 'prof-current-location-error prof-current-location-hint'
                          : 'prof-current-location-hint'
                      }
                      value={extDraft.current_location}
                      onChange={(e) => updateExt('current_location', e.target.value)}
                      placeholder={pe.currentLocationPlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                        fieldErrors.current_location ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <p id="prof-current-location-hint" className="mt-1 text-xs text-[#607080]">
                      {pe.currentLocationHint}
                    </p>
                    <InlineFieldError
                      id="prof-current-location-error"
                      message={fieldErrors.current_location}
                    />
                  </div>
                </div>

                {/* Professional Headline */}
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label
                      htmlFor="prof-headline"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.headlineLabel}{' '}
                      <span className="font-normal text-[#607080]">({pe.optionalBadge})</span>
                    </label>
                    <span
                      className={`text-xs tabular-nums ${
                        extDraft.headline.trim().length > EXTENDED_FIELD_MAX_LENGTHS.headline
                          ? 'font-semibold text-[#C24141]'
                          : 'text-[#607080]'
                      }`}
                    >
                      {interpolate(pe.headlineCounter, {
                        count: extDraft.headline.trim().length,
                        max: EXTENDED_FIELD_MAX_LENGTHS.headline,
                      })}
                    </span>
                  </div>
                  <input
                    id="prof-headline"
                    type="text"
                    disabled={!extLoaded}
                    aria-invalid={Boolean(fieldErrors.headline) || undefined}
                    aria-describedby={
                      fieldErrors.headline
                        ? 'prof-headline-error prof-headline-hint'
                        : 'prof-headline-hint'
                    }
                    value={extDraft.headline}
                    onChange={(e) => updateExt('headline', e.target.value)}
                    placeholder={pe.headlinePlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                      fieldErrors.headline ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <p id="prof-headline-hint" className="mt-1 text-xs text-[#607080]">
                    {pe.headlineExample}
                  </p>
                  <InlineFieldError id="prof-headline-error" message={fieldErrors.headline} />
                </div>

                {/* Career Summary */}
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label htmlFor="prof-summary" className="block text-sm font-semibold text-[#102536]">
                      {g.careerSummaryLabel}
                    </label>
                    <span
                      className={`text-xs tabular-nums ${
                        (coreDraft.career_summary || '').trim().length >
                        PROFILE_FIELD_MAX_LENGTHS.career_summary
                          ? 'font-semibold text-[#C24141]'
                          : 'text-[#607080]'
                      }`}
                    >
                      {interpolate(w.charCount, {
                        count: (coreDraft.career_summary || '')
                          .trim()
                          .length.toLocaleString('en-US'),
                        max: PROFILE_FIELD_MAX_LENGTHS.career_summary.toLocaleString('en-US'),
                      })}
                    </span>
                  </div>
                  <p id="prof-summary-hint" className="mt-1 text-xs text-[#607080]">
                    {g.careerSummaryGuidance}
                  </p>
                  <textarea
                    id="prof-summary"
                    rows={4}
                    aria-invalid={Boolean(fieldErrors.career_summary) || undefined}
                    aria-describedby={
                      fieldErrors.career_summary
                        ? 'prof-summary-error prof-summary-hint'
                        : 'prof-summary-hint'
                    }
                    value={coreDraft.career_summary}
                    onChange={(e) => updateCore('career_summary', e.target.value)}
                    placeholder={g.careerSummaryPlaceholder}
                    className={`mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.career_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  {(coreDraft.career_summary || '').trim().length >
                    PROFILE_FIELD_MAX_LENGTHS.career_summary &&
                    isLegacyUnchangedString('career_summary', coreDraft.career_summary || '') &&
                    !fieldErrors.career_summary && (
                      <p className="mt-1.5 text-xs text-[#B45309]">{g.legacySummaryNotice}</p>
                    )}
                  <InlineFieldError id="prof-summary-error" message={fieldErrors.career_summary} />
                </div>
              </section>
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 2: ACADEMIC BACKGROUND (Tour Target preserved)         */}
          {/* ============================================================== */}
          {activeSection === 'academic' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              {/* Primary Qualification (Core Legacy) */}
              <section
                data-tour="grad-profile-education"
                className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5"
              >
                <h3 className="text-base font-bold text-[#0D2942]">{pe.primaryAcademicCardTitle}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="prof-inst" className="block text-sm font-semibold text-[#102536]">
                      {w.institutionLabel}
                    </label>
                    <input
                      id="prof-inst"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.institution) || undefined}
                      aria-describedby={fieldErrors.institution ? 'prof-inst-error' : undefined}
                      value={coreDraft.institution}
                      onChange={(e) => updateCore('institution', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.institution ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-inst-error" message={fieldErrors.institution} />
                  </div>

                  <div>
                    <label htmlFor="prof-fac" className="block text-sm font-semibold text-[#102536]">
                      {g.facultySlash}
                    </label>
                    <input
                      id="prof-fac"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.faculty) || undefined}
                      aria-describedby={fieldErrors.faculty ? 'prof-fac-error' : undefined}
                      value={coreDraft.faculty}
                      onChange={(e) => updateCore('faculty', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.faculty ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-fac-error" message={fieldErrors.faculty} />
                  </div>

                  <div>
                    <label htmlFor="prof-qual" className="block text-sm font-semibold text-[#102536]">
                      {w.qualificationLabel}
                    </label>
                    <select
                      id="prof-qual"
                      value={coreDraft.qualification_level}
                      onChange={(e) =>
                        updateCore('qualification_level', e.target.value as QualificationLevel)
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectQualification}</option>
                      {QUALIFICATION_LEVEL_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getQualificationLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="prof-prog" className="block text-sm font-semibold text-[#102536]">
                      {g.programmeSlash}
                    </label>
                    <input
                      id="prof-prog"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.programme) || undefined}
                      aria-describedby={fieldErrors.programme ? 'prof-prog-error' : undefined}
                      value={coreDraft.programme}
                      onChange={(e) => updateCore('programme', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.programme ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-prog-error" message={fieldErrors.programme} />
                  </div>

                  <div>
                    <label htmlFor="prof-year" className="block text-sm font-semibold text-[#102536]">
                      {w.gradYearLabel}
                    </label>
                    <select
                      id="prof-year"
                      aria-invalid={Boolean(fieldErrors.graduation_year) || undefined}
                      aria-describedby={fieldErrors.graduation_year ? 'prof-year-error' : undefined}
                      value={coreDraft.graduation_year ? String(coreDraft.graduation_year) : ''}
                      onChange={(e) =>
                        updateCore(
                          'graduation_year',
                          e.target.value ? Number(e.target.value) : null
                        )
                      }
                      className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                        fieldErrors.graduation_year ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    >
                      <option value="">{w.selectYear}</option>
                      {coreDraft.graduation_year !== null &&
                        coreDraft.graduation_year !== undefined &&
                        !isValidGraduationYear(coreDraft.graduation_year) && (
                          <option value={String(coreDraft.graduation_year)}>
                            {coreDraft.graduation_year} {g.legacyValueTag}
                          </option>
                        )}
                      {GRADUATION_YEAR_OPTIONS.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <InlineFieldError id="prof-year-error" message={fieldErrors.graduation_year} />
                  </div>

                  <div>
                    <label htmlFor="prof-trans" className="block text-sm font-semibold text-[#102536]">
                      {w.transcriptLabel}
                    </label>
                    <select
                      id="prof-trans"
                      value={coreDraft.transcript_status}
                      onChange={(e) =>
                        updateCore('transcript_status', e.target.value as TranscriptStatus)
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectTranscript}</option>
                      {TRANSCRIPT_STATUS_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getTranscriptStatusLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Extended Academic Stage, Expected Graduation Month & CGPA */}
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#0D2942]">
                    {pe.extendedAcademicCardTitle}
                  </h3>
                  <span className="text-xs font-medium text-[#607080]">{pe.optionalBadge}</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prof-academic-stage"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.academicStageLabel}
                    </label>
                    <select
                      id="prof-academic-stage"
                      disabled={!extLoaded}
                      value={extDraft.academic_stage || ''}
                      onChange={(e) =>
                        updateExt(
                          'academic_stage',
                          e.target.value ? (e.target.value as AcademicStage) : null
                        )
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080]"
                    >
                      <option value="">{pe.academicStagePlaceholder}</option>
                      {ACADEMIC_STAGE_VALUES.map((stage) => (
                        <option key={stage} value={stage}>
                          {ACADEMIC_STAGE_LABELS[stage][locale]}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-[#607080]">{pe.academicStageHint}</p>
                  </div>

                  <div>
                    <MonthYearPicker
                      idPrefix="prof-exp-grad-month"
                      label={pe.expectedGradMonthLabel}
                      value={extDraft.expected_graduation_month}
                      onChange={(val) => updateExt('expected_graduation_month', val)}
                      locale={locale}
                      disabled={!extLoaded}
                      error={fieldErrors.expected_graduation_month}
                      hint={pe.expectedGradMonthHint}
                    />
                  </div>
                </div>

                {isActiveStudentStage && (
                  <div className="rounded-xl border border-[#BEECE8] bg-[#E6F7F5]/70 px-4 py-3 text-xs leading-relaxed text-[#0D2942]">
                    {pe.activeStudentGradGuidance}
                  </div>
                )}

                {/* CGPA & Scale Pair */}
                <div className="border-t border-[#EDF2F7] pt-4 space-y-2.5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="prof-cgpa" className="block text-sm font-semibold text-[#102536]">
                        {pe.cgpaLabel}
                      </label>
                      <input
                        id="prof-cgpa"
                        type="text"
                        inputMode="decimal"
                        disabled={!extLoaded}
                        aria-invalid={Boolean(fieldErrors.cgpa) || undefined}
                        aria-describedby={
                          fieldErrors.cgpa ? 'prof-cgpa-error prof-cgpa-hint' : 'prof-cgpa-hint'
                        }
                        value={cgpaInput}
                        onChange={(e) => {
                          cgpaInputRef.current = e.target.value;
                          setCgpaInput(e.target.value);
                          setSaveMainError('');
                          setSaveMainSuccess('');
                          setFieldErrors((prev) => {
                            if (!prev.cgpa) return prev;
                            const next = { ...prev };
                            delete next.cgpa;
                            return next;
                          });
                        }}
                        placeholder={pe.cgpaPlaceholder}
                        className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base tabular-nums disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                          fieldErrors.cgpa ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                        }`}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="prof-cgpa-scale"
                          className="block text-sm font-semibold text-[#102536]"
                        >
                          {pe.cgpaScaleLabel}
                        </label>
                        {(cgpaInput !== '' || cgpaScaleInput !== '') && (
                          <button
                            type="button"
                            disabled={!extLoaded}
                            onClick={() => {
                              cgpaInputRef.current = '';
                              cgpaScaleInputRef.current = '';
                              setCgpaInput('');
                              setCgpaScaleInput('');
                              setFieldErrors((prev) => {
                                if (!prev.cgpa) return prev;
                                const next = { ...prev };
                                delete next.cgpa;
                                return next;
                              });
                            }}
                            className="text-xs font-semibold text-[#008278] hover:text-[#0D2942] hover:underline cursor-pointer"
                          >
                            {pe.clearCgpaBtn}
                          </button>
                        )}
                      </div>
                      <input
                        id="prof-cgpa-scale"
                        type="text"
                        inputMode="decimal"
                        disabled={!extLoaded}
                        aria-invalid={Boolean(fieldErrors.cgpa) || undefined}
                        value={cgpaScaleInput}
                        onChange={(e) => {
                          cgpaScaleInputRef.current = e.target.value;
                          setCgpaScaleInput(e.target.value);
                          setSaveMainError('');
                          setSaveMainSuccess('');
                          setFieldErrors((prev) => {
                            if (!prev.cgpa) return prev;
                            const next = { ...prev };
                            delete next.cgpa;
                            return next;
                          });
                        }}
                        placeholder={pe.cgpaScalePlaceholder}
                        className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base tabular-nums disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                          fieldErrors.cgpa ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                        }`}
                      />
                    </div>
                  </div>
                  <p id="prof-cgpa-hint" className="text-xs text-[#607080]">
                    {pe.cgpaHint}
                  </p>
                  <InlineFieldError id="prof-cgpa-error" message={fieldErrors.cgpa} />
                </div>
              </section>

              {/* Additional Education History */}
              {extLoaded && (
                <AdditionalEducationEditor
                  entries={extDraft.additional_education}
                  onChange={(next) => updateExt('additional_education', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.additional_education}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 3: CAREER PREFERENCES                                  */}
          {/* ============================================================== */}
          {activeSection === 'preferences' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prof-opp-pref"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.opportunityPrefLabel}{' '}
                      <span className="font-normal text-[#607080]">({pe.optionalBadge})</span>
                    </label>
                    <select
                      id="prof-opp-pref"
                      disabled={!extLoaded}
                      value={extDraft.opportunity_preference || ''}
                      onChange={(e) =>
                        updateExt(
                          'opportunity_preference',
                          e.target.value ? (e.target.value as OpportunityPreference) : null
                        )
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080]"
                    >
                      <option value="">{pe.opportunityPrefPlaceholder}</option>
                      {OPPORTUNITY_PREFERENCE_VALUES.map((pref) => (
                        <option key={pref} value={pref}>
                          {OPPORTUNITY_PREFERENCE_LABELS[pref][locale]}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-[#607080]">{pe.opportunityPrefHint}</p>
                  </div>

                  <div>
                    <label
                      htmlFor="prof-emp-status"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.employmentStatusFieldLabel}
                    </label>
                    <select
                      id="prof-emp-status"
                      value={coreDraft.employment_status}
                      onChange={(e) =>
                        updateCore('employment_status', e.target.value as EmploymentStatus)
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{pe.employmentStatusFieldPlaceholder}</option>
                      {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {getEmploymentStatusOptionCopy(opt.value, locale).title}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-[#607080]">{pe.employmentStatusSyncNote}</p>
                  </div>

                  <div>
                    <label htmlFor="prof-field" className="block text-sm font-semibold text-[#102536]">
                      {g.preferredCareerField}
                    </label>
                    <input
                      id="prof-field"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.preferred_field) || undefined}
                      aria-describedby={fieldErrors.preferred_field ? 'prof-field-error' : undefined}
                      value={coreDraft.preferred_field}
                      onChange={(e) => updateCore('preferred_field', e.target.value)}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.preferred_field ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-field-error" message={fieldErrors.preferred_field} />
                  </div>

                  <div>
                    <label htmlFor="prof-loc" className="block text-sm font-semibold text-[#102536]">
                      {w.preferredLocationLabel}
                    </label>
                    <select
                      id="prof-loc"
                      value={coreDraft.preferred_location}
                      onChange={(e) => updateCore('preferred_location', e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{g.selectPreferredLocation}</option>
                      {SABAH_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {getLocationLabel(loc, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="prof-avail" className="block text-sm font-semibold text-[#102536]">
                      {g.availabilityLabel}
                    </label>
                    <select
                      id="prof-avail"
                      value={coreDraft.availability}
                      onChange={(e) => updateCore('availability', e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectAvailability}</option>
                      {coreDraft.availability && !isStandardAvailability(coreDraft.availability) && (
                        <option value={coreDraft.availability}>
                          {coreDraft.availability} {g.legacyValueTag}
                        </option>
                      )}
                      {AVAILABILITY_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getAvailabilityLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="prof-exp" className="block text-sm font-semibold text-[#102536]">
                      {g.experienceLabel}
                    </label>
                    <select
                      id="prof-exp"
                      value={coreDraft.experience_years || ''}
                      onChange={(e) => updateCore('experience_years', e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectExperience}</option>
                      {coreDraft.experience_years &&
                        !isStandardExperienceYears(coreDraft.experience_years) && (
                          <option value={coreDraft.experience_years}>
                            {coreDraft.experience_years} {g.legacyValueTag}
                          </option>
                        )}
                      {EXPERIENCE_YEARS_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getExperienceLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="prof-sal" className="block text-sm font-semibold text-[#102536]">
                      {g.salaryOptionalLabel}
                    </label>
                    <input
                      id="prof-sal"
                      type="number"
                      min={0}
                      step={100}
                      aria-invalid={Boolean(fieldErrors.expected_salary_rm) || undefined}
                      aria-describedby={
                        fieldErrors.expected_salary_rm ? 'prof-sal-error' : 'prof-sal-hint'
                      }
                      value={salaryInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        salaryInputRef.current = raw;
                        setSalaryInput(raw);
                        setSaveMainError('');
                        setSaveMainSuccess('');
                        setFieldErrors((prev) => {
                          if (!prev.expected_salary_rm) return prev;
                          const next = { ...prev };
                          delete next.expected_salary_rm;
                          return next;
                        });
                      }}
                      className={`mt-1.5 min-h-11 w-full sm:max-w-xs rounded-lg border px-3.5 py-2.5 text-base tabular-nums ${
                        fieldErrors.expected_salary_rm ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    {fieldErrors.expected_salary_rm ? (
                      <InlineFieldError
                        id="prof-sal-error"
                        message={fieldErrors.expected_salary_rm}
                      />
                    ) : (
                      <p id="prof-sal-hint" className="mt-1 text-xs text-[#607080]">
                        {g.salaryHint}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 4: WORK EXPERIENCE                                     */}
          {/* ============================================================== */}
          {activeSection === 'work' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              {/* Legacy Primary Internship Summary (Backward-Compatible) */}
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#0D2942]">
                    {pe.legacyInternshipCardTitle}
                  </h3>
                  <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coreDraft.internship_not_applicable}
                      onChange={(e) => updateCore('internship_not_applicable', e.target.checked)}
                      className="h-5 w-5 rounded border-[#CBD5E1]"
                    />
                    <span>{g.notApplicable}</span>
                  </label>
                </div>
                <p className="text-xs leading-relaxed text-[#607080]">
                  {pe.legacyInternshipCompatNote}
                </p>

                {!coreDraft.internship_not_applicable && (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <input
                          id="prof-int-org"
                          type="text"
                          aria-label={g.internshipCompanyAria}
                          aria-invalid={Boolean(fieldErrors.internship_org) || undefined}
                          aria-describedby={
                            fieldErrors.internship_org ? 'prof-int-org-error' : undefined
                          }
                          value={coreDraft.internship_org}
                          onChange={(e) => updateCore('internship_org', e.target.value)}
                          placeholder={g.internshipOrgPlaceholder}
                          className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.internship_org ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="prof-int-org-error"
                          message={fieldErrors.internship_org}
                        />
                      </div>
                      <div>
                        <input
                          id="prof-int-role"
                          type="text"
                          aria-label={g.internshipRoleAria}
                          aria-invalid={Boolean(fieldErrors.internship_role) || undefined}
                          aria-describedby={
                            fieldErrors.internship_role ? 'prof-int-role-error' : undefined
                          }
                          value={coreDraft.internship_role}
                          onChange={(e) => updateCore('internship_role', e.target.value)}
                          placeholder={g.internshipRolePlaceholder}
                          className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.internship_role ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="prof-int-role-error"
                          message={fieldErrors.internship_role}
                        />
                      </div>
                    </div>
                    <div>
                      <textarea
                        id="prof-int-summary"
                        rows={3}
                        aria-label={g.internshipSummaryAria}
                        aria-invalid={Boolean(fieldErrors.internship_summary) || undefined}
                        aria-describedby={
                          fieldErrors.internship_summary ? 'prof-int-summary-error' : undefined
                        }
                        value={coreDraft.internship_summary}
                        onChange={(e) => updateCore('internship_summary', e.target.value)}
                        placeholder={g.internshipSummaryPlaceholder}
                        className={`w-full rounded-lg border px-3.5 py-2.5 text-base ${
                          fieldErrors.internship_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                        }`}
                      />
                      <InlineFieldError
                        id="prof-int-summary-error"
                        message={fieldErrors.internship_summary}
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Structured Work Experiences */}
              {extLoaded && (
                <WorkExperienceEditor
                  entries={extDraft.work_experiences}
                  onChange={(next) => updateExt('work_experiences', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.work_experiences}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 5: PROJECTS                                            */}
          {/* ============================================================== */}
          {activeSection === 'projects' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              {/* Legacy FYP Summary (Backward-Compatible) */}
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#0D2942]">{pe.legacyFypCardTitle}</h3>
                  <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coreDraft.fyp_not_applicable}
                      onChange={(e) => updateCore('fyp_not_applicable', e.target.checked)}
                      className="h-5 w-5 rounded border-[#CBD5E1]"
                    />
                    <span>{g.notApplicable}</span>
                  </label>
                </div>
                <p className="text-xs leading-relaxed text-[#607080]">{pe.legacyFypCompatNote}</p>

                {!coreDraft.fyp_not_applicable && (
                  <div className="space-y-3">
                    <div>
                      <input
                        id="prof-fyp-title"
                        type="text"
                        aria-label={g.projectTitleAria}
                        aria-invalid={Boolean(fieldErrors.fyp_title) || undefined}
                        aria-describedby={fieldErrors.fyp_title ? 'prof-fyp-title-error' : undefined}
                        value={coreDraft.fyp_title}
                        onChange={(e) => updateCore('fyp_title', e.target.value)}
                        placeholder={g.projectTitlePlaceholder}
                        className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                          fieldErrors.fyp_title ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                        }`}
                      />
                      <InlineFieldError id="prof-fyp-title-error" message={fieldErrors.fyp_title} />
                    </div>
                    <div>
                      <textarea
                        id="prof-fyp-summary"
                        rows={3}
                        aria-label={g.projectDescAria}
                        aria-invalid={Boolean(fieldErrors.fyp_summary) || undefined}
                        aria-describedby={
                          fieldErrors.fyp_summary ? 'prof-fyp-summary-error' : undefined
                        }
                        value={coreDraft.fyp_summary}
                        onChange={(e) => updateCore('fyp_summary', e.target.value)}
                        placeholder={g.projectDescPlaceholder}
                        className={`w-full rounded-lg border px-3.5 py-2.5 text-base ${
                          fieldErrors.fyp_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                        }`}
                      />
                      <InlineFieldError
                        id="prof-fyp-summary-error"
                        message={fieldErrors.fyp_summary}
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* Structured Projects */}
              {extLoaded && (
                <ProjectsEditor
                  entries={extDraft.projects}
                  onChange={(next) => updateExt('projects', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.projects}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 6: ACTIVITIES & AWARDS                                 */}
          {/* ============================================================== */}
          {activeSection === 'activities' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              {extLoaded && (
                <ActivitiesAwardsEditor
                  entries={extDraft.activities_awards}
                  onChange={(next) => updateExt('activities_awards', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.activities_awards}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 7: SKILLS & CERTIFICATIONS (Tour Target preserved)     */}
          {/* ============================================================== */}
          {activeSection === 'skills' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              <section
                data-tour="grad-profile-skills"
                className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-[#0D2942]">{pe.coreSkillsCardTitle}</h3>
                    <p className="mt-0.5 text-xs text-[#607080]">{g.sec2Hint}</p>
                  </div>
                  <select
                    aria-label={g.disciplineExamplesAria}
                    value={disciplinePreset}
                    onChange={(e) => setDisciplinePreset(e.target.value)}
                    className="min-h-11 w-full sm:w-auto rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base sm:text-sm"
                  >
                    {Object.keys(DISCIPLINE_SKILL_SUGGESTIONS).map((d) => (
                      <option key={d} value={d}>
                        {interpolate(g.examplesPrefix, {
                          discipline: getDisciplineLabel(d, locale),
                        })}
                      </option>
                    ))}
                  </select>
                </div>

                <SkillTagInput
                  id="prof-tech-skills"
                  label={w.techSkillsLabel}
                  tags={coreDraft.technical_skills}
                  onChange={(tags) => updateCore('technical_skills', tags)}
                  suggestions={DISCIPLINE_SKILL_SUGGESTIONS[disciplinePreset] || []}
                  locale={locale}
                />
                <SkillTagInput
                  id="prof-prac-skills"
                  label={w.practicalSkillsLabel}
                  tags={coreDraft.practical_skills}
                  onChange={(tags) => updateCore('practical_skills', tags)}
                  suggestions={PRACTICAL_SKILL_SUGGESTIONS}
                  locale={locale}
                />
                <SkillTagInput
                  id="prof-soft-skills"
                  label={g.softSkillsLabel}
                  tags={coreDraft.soft_skills}
                  onChange={(tags) => updateCore('soft_skills', tags)}
                  suggestions={SOFT_SKILL_SUGGESTIONS}
                  locale={locale}
                />

                <div>
                  <span className="block text-sm font-semibold text-[#102536]">
                    {w.languagesLabel}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {LANGUAGE_OPTIONS.map((lang) => {
                      const active = coreDraft.languages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() =>
                            updateCore(
                              'languages',
                              active
                                ? coreDraft.languages.filter((l) => l !== lang)
                                : [...coreDraft.languages, lang]
                            )
                          }
                          aria-pressed={active}
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium cursor-pointer ${
                            active
                              ? 'border-[#0D2942] bg-[#E6F7F5] text-[#0D2942]'
                              : 'border-[#CBD5E1] bg-white text-[#607080]'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          <span>{lang}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <SkillTagInput
                  id="prof-certs"
                  label={g.certificationsLabel}
                  tags={coreDraft.certifications}
                  onChange={(tags) => updateCore('certifications', tags)}
                  placeholder={g.certificationsPlaceholder}
                  locale={locale}
                />
              </section>

              {/* Detailed Structured Certifications */}
              {extLoaded && (
                <DetailedCertificationsEditor
                  entries={extDraft.detailed_certifications}
                  onChange={(next) => updateExt('detailed_certifications', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.detailed_certifications}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 8: PROFESSIONAL LINKS                                  */}
          {/* ============================================================== */}
          {activeSection === 'links' && (
            <form onSubmit={handleSaveMain} noValidate className="space-y-5">
              <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#0D2942]">{pe.linksCardTitle}</h3>
                  <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-[#607080]">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                      aria-hidden="true"
                    />
                    <span>{pe.linksPrivacyNote}</span>
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="prof-url" className="block text-sm font-semibold text-[#102536]">
                      {g.portfolioOptionalLabel}
                    </label>
                    <input
                      id="prof-url"
                      type="url"
                      aria-invalid={Boolean(fieldErrors.portfolio_url) || undefined}
                      aria-describedby={fieldErrors.portfolio_url ? 'prof-url-error' : undefined}
                      value={coreDraft.portfolio_url}
                      onChange={(e) => updateCore('portfolio_url', e.target.value)}
                      placeholder="https://example.com/your-portfolio"
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.portfolio_url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-url-error" message={fieldErrors.portfolio_url} />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-linkedin"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.linkedinUrlLabel}
                    </label>
                    <input
                      id="prof-linkedin"
                      type="url"
                      disabled={!extLoaded}
                      aria-invalid={Boolean(fieldErrors.linkedin_url) || undefined}
                      aria-describedby={
                        fieldErrors.linkedin_url ? 'prof-linkedin-error' : undefined
                      }
                      value={extDraft.linkedin_url}
                      onChange={(e) => updateExt('linkedin_url', e.target.value)}
                      placeholder={pe.linkedinUrlPlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                        fieldErrors.linkedin_url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-linkedin-error" message={fieldErrors.linkedin_url} />
                  </div>

                  <div>
                    <label
                      htmlFor="prof-github"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {pe.githubUrlLabel}
                    </label>
                    <input
                      id="prof-github"
                      type="url"
                      disabled={!extLoaded}
                      aria-invalid={Boolean(fieldErrors.github_url) || undefined}
                      aria-describedby={fieldErrors.github_url ? 'prof-github-error' : undefined}
                      value={extDraft.github_url}
                      onChange={(e) => updateExt('github_url', e.target.value)}
                      placeholder={pe.githubUrlPlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base disabled:bg-[#F5F7FA] disabled:text-[#607080] ${
                        fieldErrors.github_url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError id="prof-github-error" message={fieldErrors.github_url} />
                  </div>
                </div>
              </section>

              {/* Additional Professional Links (max 3) */}
              {extLoaded && (
                <OtherLinksEditor
                  entries={extDraft.other_links}
                  onChange={(next) => updateExt('other_links', next)}
                  onDraftStateChange={handleStructuredDraftStateChange}
                  discardSignal={discardSignal}
                  externalError={structuredExternalErrors.other_links}
                  unfinishedNotice={unfinishedSaveNotice}
                  locale={locale}
                />
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* SECTION 9: PRIVATE PROFESSIONAL REFERENCES (Dedicated Save)    */}
          {/* ============================================================== */}
          {activeSection === 'references' && (
            <PrivateReferencesEditor
              entries={refsDraft}
              savedEntries={savedRefs}
              loading={refsLoading}
              loadError={refsLoadError}
              saving={refsSaving}
              dirty={refsDirty}
              saveError={refsSaveError}
              saveSuccess={refsSaveSuccess}
              onRetryLoad={() => {
                void loadReferences(profile.id, sessionGenRef.current);
              }}
              onChange={(next) => {
                refsDraftRef.current = next;
                setRefsDraft(next);
                setRefsSaveError('');
                setRefsSaveSuccess('');
              }}
              onSave={async () => {
                const res = await handleSaveReferences();
                return res.requestsSucceeded;
              }}
              onDiscard={handleDiscardReferences}
              onClearAlerts={() => {
                setRefsSaveError('');
                setRefsSaveSuccess('');
              }}
              onDraftStateChange={handleStructuredDraftStateChange}
              discardSignal={discardSignal}
              externalError={structuredExternalErrors.professional_references}
              unfinishedNotice={unfinishedSaveNotice}
              locale={locale}
            />
          )}

          {/* Bottom Navigation & Save Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {!isReferencesSection && (
                <button
                  type="button"
                  onClick={() => handleSaveMain()}
                  disabled={savingMain}
                  className="inline-flex min-h-11 flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                >
                  {savingMain && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{savingMain ? pe.savingSectionBtn : pe.saveSectionBtn}</span>
                </button>
              )}
              {!isReferencesSection && (coreDirty || extDirty || hasUnfinishedStructuredDraft) && (
                <button
                  type="button"
                  onClick={handleDiscardMain}
                  disabled={savingMain}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#F5F7FA] disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{pe.cancelSectionBtn}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentIdx > 0 && (
                <button
                  type="button"
                  onClick={() => goToSection(PROFILE_EDITOR_SECTION_ORDER[currentIdx - 1])}
                  className="inline-flex min-h-11 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{pe.prevSectionBtn}</span>
                </button>
              )}
              {currentIdx < PROFILE_EDITOR_SECTION_ORDER.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToSection(PROFILE_EDITOR_SECTION_ORDER[currentIdx + 1])}
                  className="inline-flex min-h-11 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  <span>{pe.nextSectionBtn}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenResume}
                  className="inline-flex min-h-11 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-[#008278]/40 bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#BEECE8] cursor-pointer"
                >
                  <span>{g.previewResumeArrow}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Accessible Unfinished Entry Section-Switch Confirmation Dialog (UX-5C-001 / UX-5C-005) */}
      {pendingSectionSwitch && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0D2942]/50 p-4 backdrop-blur-xs"
          role="presentation"
          onClick={dismissSectionSwitchDialog}
        >
          <div
            ref={sectionDialogRef}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unfinished-entry-dialog-title"
            aria-describedby="unfinished-entry-dialog-desc"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-xl space-y-4 outline-none"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
              <div className="min-w-0">
                <h2
                  id="unfinished-entry-dialog-title"
                  className="text-base font-bold text-[#0D2942]"
                >
                  {pe.unfinishedEntryLeaveTitle}
                </h2>
                <p
                  id="unfinished-entry-dialog-desc"
                  className="mt-1.5 text-sm leading-relaxed text-[#475569]"
                >
                  {pe.unfinishedEntryLeaveBody}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  const target = pendingSectionSwitch;
                  sectionRestoreFocusRef.current = false;
                  structuredDraftStateRef.current = { open: false, dirty: false };
                  setDiscardSignal((n) => n + 1);
                  setStructuredDraftState({ open: false, dirty: false });
                  performSectionSwitch(target.next, target.focusElId);
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#FCA5A5] bg-white px-4 py-2 text-sm font-semibold text-[#C24141] hover:bg-[#FEF2F2] cursor-pointer"
              >
                {pe.discardUnfinishedEntryBtn}
              </button>
              <button
                ref={sectionStayBtnRef}
                type="button"
                onClick={() => {
                  sectionRestoreFocusRef.current = false;
                  setPendingSectionSwitch(null);
                  const formId = SECTION_FORM_ID_MAP[activeSectionRef.current];
                  if (formId) focusFieldById(formId);
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
              >
                {pe.stayFinishEntryBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
