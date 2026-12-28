import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api, ApiError } from '../../lib/apiClient';
import type { GraduateProfile } from '../../shared/types';
import type {
  ExtendedGraduateProfileFields,
  ProfessionalReferenceEntry,
  ResumePreferences,
  ResumeReferenceDisplayMode,
  ResumeTemplateId,
} from '../../shared/profileContracts';
import {
  applyTemplateSwitch,
  areResumePreferencesEqual,
  createCanonicalDefaultPreferences,
  getTemplateDefaultSpec,
  resolveEffectiveResumePreferences,
} from '../../shared/resumeTemplateDefaults';
import {
  buildSafeResumeDocumentData,
  getVisibleResumeSections,
  projectVerifiedPrintableReferences,
  reconcileResumePreferenceSave,
  type EffectiveReferenceDisplayState,
} from '../../shared/resumeBuilder';
import {
  buildPdfProfileFingerprint,
  buildPdfReferenceFingerprint,
  buildPdfSettingsFingerprint,
  evaluateResumeExportEligibility,
  isPdfExportSnapshotCurrent,
  prepareResumePdfDocumentModel,
  type ResumePdfExportSnapshot,
} from '../../shared/resumePdfModel';
import { interpolate, localizeErrorMessage, TRANSLATIONS, type Locale } from '../../shared/i18n';
import type { ManagedDownloadHandle } from './pdf/generateResumePdf';
import { ResumeTemplateSelector } from './ResumeTemplateSelector';
import { ResumePreview } from './ResumePreview';
import {
  ReferenceDisclosureModal,
  ResetTemplateDefaultsModal,
  ResumeCustomiserPanel,
  type ResumePrefLoadState,
  type ResumeRefLoadState,
  type ResumeSaveState,
} from './ResumeCustomiserPanel';

export interface ResumeSaveOutcome {
  canNavigate: boolean;
  reason:
    | 'saved'
    | 'newer_edits_remain'
    | 'save_failed'
    | 'future_version'
    | 'conflict'
    | 'load_error'
    | 'loading'
    | 'session_invalidated';
  message?: string;
  expired?: boolean;
}

export interface ResumeBuilderHandle {
  hasUnsavedChanges: () => boolean;
  canSavePreferences: () => boolean;
  savePreferences: () => Promise<ResumeSaveOutcome>;
  discardChanges: () => void;
}

function isPreferenceEditableLoadState(state: ResumePrefLoadState): boolean {
  return state === 'default' || state === 'saved' || state === 'recovered';
}

interface ResumeBuilderProps {
  profile: GraduateProfile;
  locale: Locale;
  onEditProfile: () => void;
  profileSaveVersion: number;
  sessionResetKey: string;
  onDirtyChange?: (dirty: boolean) => void;
  onModalOpenChange?: (open: boolean) => void;
  builderHandleRef?: React.MutableRefObject<ResumeBuilderHandle | null>;
}

type ExtendedLoadStatus = 'loading' | 'ready' | 'error';
type PdfExportState = 'idle' | 'generating' | 'initiated' | 'error' | 'cancelled';

export function ResumeBuilder({
  profile,
  locale,
  onEditProfile,
  profileSaveVersion,
  sessionResetKey,
  onDirtyChange,
  onModalOpenChange,
  builderHandleRef,
}: ResumeBuilderProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;

  // Extended profile state
  const [extStatus, setExtStatus] = useState<ExtendedLoadStatus>('loading');
  const [extendedFields, setExtendedFields] =
    useState<ExtendedGraduateProfileFields | null>(null);
  const [extErrorMsg, setExtErrorMsg] = useState('');
  const [showPartialFallback, setShowPartialFallback] = useState(false);

  // Persistent design preference state
  const initialDefault = useMemo(
    () => createCanonicalDefaultPreferences('ats_friendly', locale),
    // Only used as initial render seed before GET /resume-preferences resolves
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [prefLoadState, setPrefLoadState] = useState<ResumePrefLoadState>('loading');
  const [savedBaseline, setSavedBaseline] = useState<ResumePreferences>(initialDefault);
  const [draft, setDraft] = useState<ResumePreferences>(initialDefault);
  const [saveState, setSaveState] = useState<ResumeSaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [saveErrorField, setSaveErrorField] = useState<string | undefined>(undefined);
  const [newerEditsNotice, setNewerEditsNotice] = useState(false);
  const [conflictRefreshing, setConflictRefreshing] = useState(false);
  const [conflictResolvedNotice, setConflictResolvedNotice] = useState(false);

  // Private professional references state (in-memory only, current-session confirmation gated)
  const [refSessionConfirmed, setRefSessionConfirmed] = useState(false);
  const [refLoadState, setRefLoadState] = useState<ResumeRefLoadState>('idle');
  const [refLoadError, setRefLoadError] = useState('');
  const [privateReferences, setPrivateReferences] = useState<ProfessionalReferenceEntry[]>([]);
  const [refConfirmModalOpen, setRefConfirmModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  // Direct PDF export state (lazy-loaded client-side @react-pdf/renderer)
  const [pdfExportState, setPdfExportState] = useState<PdfExportState>('idle');
  const [pdfErrorMsg, setPdfErrorMsg] = useState('');
  const [pdfLastFilename, setPdfLastFilename] = useState('');

  // Mutable refs for race-safe async checks and synchronous nav-guard evaluation
  const fetchGenRef = useRef(0);
  const prefFetchGenRef = useRef(0);
  const refFetchGenRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const activeSessionRef = useRef(`${profile.id}::${sessionResetKey}`);
  activeSessionRef.current = `${profile.id}::${sessionResetKey}`;

  // PDF async invalidation & Object URL cleanup refs
  const isMountedRef = useRef(true);
  const pdfRequestIdRef = useRef(0);
  const pdfInFlightRef = useRef(false);
  const activeDownloadHandlesRef = useRef<ManagedDownloadHandle[]>([]);
  const settingsFingerprintRef = useRef('');
  const refFingerprintRef = useRef('');
  const profileFingerprintRef = useRef('');

  const draftRef = useRef<ResumePreferences>(draft);
  const savedBaselineRef = useRef<ResumePreferences>(savedBaseline);
  const baselineUpdatedAtRef = useRef<string | null>(null);
  const prefLoadStateRef = useRef<ResumePrefLoadState>(prefLoadState);
  const saveStateRef = useRef<ResumeSaveState>(saveState);
  saveStateRef.current = saveState;
  const refSessionConfirmedRef = useRef(false);
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

  const revokeAllActivePdfUrls = useCallback(() => {
    const handles = activeDownloadHandlesRef.current;
    activeDownloadHandlesRef.current = [];
    for (const handle of handles) {
      try {
        handle.revokeNow();
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  const invalidateActivePdfExports = useCallback(
    (options?: { markCancelledIfGenerating?: boolean; revokeUrls?: boolean }) => {
      const wasGenerating = pdfInFlightRef.current;
      pdfRequestIdRef.current += 1;
      pdfInFlightRef.current = false;
      if (options?.revokeUrls) {
        revokeAllActivePdfUrls();
      }
      if (wasGenerating && options?.markCancelledIfGenerating) {
        setPdfExportState('cancelled');
        setPdfErrorMsg('');
      } else if (!wasGenerating) {
        setPdfExportState((prev) =>
          prev === 'initiated' || prev === 'cancelled' || prev === 'error' ? 'idle' : prev
        );
        setPdfErrorMsg('');
      } else {
        setPdfExportState('idle');
        setPdfErrorMsg('');
      }
    },
    [revokeAllActivePdfUrls]
  );

  const clearPrivateReferencesMemory = useCallback(() => {
    refFetchGenRef.current += 1;
    refSessionConfirmedRef.current = false;
    refFingerprintRef.current = buildPdfReferenceFingerprint('upon_request', false, 0);
    setRefSessionConfirmed(false);
    setPrivateReferences([]);
    setRefLoadState('idle');
    setRefLoadError('');
    invalidateActivePdfExports({ markCancelledIfGenerating: true, revokeUrls: true });
  }, [invalidateActivePdfExports]);

  const loadExtendedProfile = useCallback(async () => {
    const gen = ++fetchGenRef.current;
    const expectedSession = `${profile.id}::${sessionResetKey}`;
    setExtStatus('loading');
    setExtendedFields(null);
    setExtErrorMsg('');
    setShowPartialFallback(false);

    try {
      const response = await api.getGraduateExtended(profile.id);
      if (fetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      setExtendedFields(response);
      setExtStatus('ready');
    } catch (err) {
      if (fetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      setExtendedFields(null);
      setExtStatus('error');
      setExtErrorMsg(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, localeRef.current)
          : TRANSLATIONS[localeRef.current].resumeBuilder.extendedErrorBody
      );
    }
  }, [profile.id, sessionResetKey]);

  const loadResumePreferences = useCallback(async () => {
    const gen = ++prefFetchGenRef.current;
    const expectedSession = `${profile.id}::${sessionResetKey}`;
    prefLoadStateRef.current = 'loading';
    setPrefLoadState('loading');
    saveStateRef.current = 'idle';
    setSaveState('idle');
    setSaveError('');
    setSaveErrorField(undefined);
    setNewerEditsNotice(false);
    setConflictRefreshing(false);
    setConflictResolvedNotice(false);

    try {
      const res = await api.getGraduateResumePreferences(profile.id, localeRef.current);
      if (prefFetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      const effectiveLoaded = resolveEffectiveResumePreferences(res.preferences).effective;
      savedBaselineRef.current = effectiveLoaded;
      draftRef.current = effectiveLoaded;
      baselineUpdatedAtRef.current = res.updated_at;
      setSavedBaseline(effectiveLoaded);
      setDraft(effectiveLoaded);
      prefLoadStateRef.current = res.status;
      setPrefLoadState(res.status);
    } catch {
      if (prefFetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      const fallback = createCanonicalDefaultPreferences('ats_friendly', localeRef.current);
      savedBaselineRef.current = fallback;
      draftRef.current = fallback;
      baselineUpdatedAtRef.current = null;
      setSavedBaseline(fallback);
      setDraft(fallback);
      prefLoadStateRef.current = 'error';
      setPrefLoadState('error');
    }
  }, [profile.id, sessionResetKey]);

  const loadPrivateReferences = useCallback(async () => {
    const isRefDisplayStillActive = () =>
      refSessionConfirmedRef.current &&
      draftRef.current.reference_display_mode === 'show_details' &&
      draftRef.current.section_visibility.references === true;

    if (!isRefDisplayStillActive()) {
      return;
    }
    const gen = ++refFetchGenRef.current;
    const expectedSession = `${profile.id}::${sessionResetKey}`;
    setRefLoadState('loading');
    setRefLoadError('');

    try {
      const refsRes = await api.getGraduateReferences(profile.id);
      if (
        refFetchGenRef.current !== gen ||
        activeSessionRef.current !== expectedSession ||
        !isRefDisplayStillActive()
      ) {
        return;
      }
      setPrivateReferences(refsRes.references);
      setRefLoadState('ready');
    } catch (err) {
      if (
        refFetchGenRef.current !== gen ||
        activeSessionRef.current !== expectedSession ||
        !isRefDisplayStillActive()
      ) {
        return;
      }
      setPrivateReferences([]);
      setRefLoadState('error');
      setRefLoadError(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, localeRef.current)
          : TRANSLATIONS[localeRef.current].resumeBuilder.refErrorBody
      );
    }
  }, [profile.id, sessionResetKey]);

  // Track component lifecycle so unmounted builders never trigger downloads or setState
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Initial & session/reset load for preferences + strict privacy reset for references & PDFs
  useEffect(() => {
    invalidateActivePdfExports({ markCancelledIfGenerating: false, revokeUrls: true });
    setPdfLastFilename('');
    clearPrivateReferencesMemory();
    setRefConfirmModalOpen(false);
    setResetModalOpen(false);
    saveInFlightRef.current = false;
    void loadResumePreferences();

    return () => {
      prefFetchGenRef.current += 1;
      refFetchGenRef.current += 1;
      pdfRequestIdRef.current += 1;
      pdfInFlightRef.current = false;
      revokeAllActivePdfUrls();
      refSessionConfirmedRef.current = false;
      refFingerprintRef.current = buildPdfReferenceFingerprint('upon_request', false, 0);
      setPrivateReferences([]);
      setRefSessionConfirmed(false);
    };
    // Run on profile or session/demo reset ONLY — never on website locale switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, sessionResetKey]);

  // Re-fetch extended profile on profile change, session reset, OR after saved profile edits
  useEffect(() => {
    invalidateActivePdfExports({ markCancelledIfGenerating: true, revokeUrls: false });
    void loadExtendedProfile();
    return () => {
      fetchGenRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, profileSaveVersion, sessionResetKey]);

  // Notify parent portal when a resume modal opens/closes (for tour suppression)
  useEffect(() => {
    onModalOpenChange?.(refConfirmModalOpen || resetModalOpen);
  }, [refConfirmModalOpen, resetModalOpen, onModalOpenChange]);

  const effectiveResult = useMemo(() => resolveEffectiveResumePreferences(draft), [draft]);
  const effectivePrefs = effectiveResult.effective;

  const isDirty = useMemo(() => {
    if (!isPreferenceEditableLoadState(prefLoadState)) return false;
    return !areResumePreferencesEqual(
      effectivePrefs,
      resolveEffectiveResumePreferences(savedBaseline).effective
    );
  }, [effectivePrefs, savedBaseline, prefLoadState]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const updateDraft = useCallback(
    (updater: (prev: ResumePreferences) => ResumePreferences) => {
      if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
      const next = updater(draftRef.current);
      draftRef.current = next;
      settingsFingerprintRef.current = buildPdfSettingsFingerprint(next);
      setDraft(next);
      setSaveState((prev) => (prev === 'saved' || prev === 'error' ? 'idle' : prev));
      setSaveError('');
      setSaveErrorField(undefined);
      setNewerEditsNotice(false);
      setConflictResolvedNotice(false);
      invalidateActivePdfExports({ markCancelledIfGenerating: true, revokeUrls: false });

      if (
        next.reference_display_mode !== 'show_details' ||
        next.section_visibility.references === false
      ) {
        clearPrivateReferencesMemory();
      }
    },
    [clearPrivateReferencesMemory, invalidateActivePdfExports]
  );

  const handleSelectTemplate = useCallback(
    (nextTemplateId: ResumeTemplateId) => {
      if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
      updateDraft((prev) => applyTemplateSwitch(prev, nextTemplateId));
    },
    [updateDraft]
  );

  const handleSelectReferenceMode = useCallback(
    (mode: ResumeReferenceDisplayMode) => {
      if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;

      if (mode === 'show_details') {
        if (refSessionConfirmedRef.current) {
          updateDraft((prev) => ({ ...prev, reference_display_mode: 'show_details' }));
          if (draftRef.current.section_visibility.references && refLoadState === 'idle') {
            void loadPrivateReferences();
          }
        } else {
          // Do NOT fetch /references or switch to show_details until confirmed in modal
          setRefConfirmModalOpen(true);
        }
        return;
      }

      // Switching away to upon_request or hidden immediately clears sensitive references
      clearPrivateReferencesMemory();
      updateDraft((prev) => ({ ...prev, reference_display_mode: mode }));
    },
    [refLoadState, updateDraft, loadPrivateReferences, clearPrivateReferencesMemory]
  );

  const handleConfirmRefDisclosure = useCallback(() => {
    if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) {
      setRefConfirmModalOpen(false);
      return;
    }
    setRefConfirmModalOpen(false);
    refSessionConfirmedRef.current = true;
    setRefSessionConfirmed(true);
    updateDraft((prev) => ({ ...prev, reference_display_mode: 'show_details' }));
    if (draftRef.current.section_visibility.references) {
      void loadPrivateReferences();
    }
  }, [updateDraft, loadPrivateReferences]);

  const handleResetSectionOrder = useCallback(() => {
    if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
    updateDraft((prev) => {
      const defaultOrder = [...getTemplateDefaultSpec(prev.template_id).defaultSectionOrder];
      return { ...prev, section_order: defaultOrder };
    });
  }, [updateDraft]);

  const handleConfirmResetDefaults = useCallback(() => {
    setResetModalOpen(false);
    if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
    clearPrivateReferencesMemory();
    updateDraft((prev) =>
      createCanonicalDefaultPreferences(prev.template_id, localeRef.current)
    );
  }, [clearPrivateReferencesMemory, updateDraft]);

  const handleDiscardChanges = useCallback(() => {
    if (saveInFlightRef.current || !isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
    const restored = resolveEffectiveResumePreferences(savedBaselineRef.current).effective;
    draftRef.current = restored;
    settingsFingerprintRef.current = buildPdfSettingsFingerprint(restored);
    setDraft(restored);
    saveStateRef.current = 'idle';
    setSaveState('idle');
    setSaveError('');
    setSaveErrorField(undefined);
    setNewerEditsNotice(false);
    setConflictResolvedNotice(false);
    // QA-5H-006: Discarding changes unconditionally clears sensitive in-memory references,
    // cancels any delayed reference fetch, and invalidates any in-flight PDF generation.
    clearPrivateReferencesMemory();
  }, [clearPrivateReferencesMemory]);

  // Conflict recovery Option 1: Fetch latest server baseline while preserving current unsaved draft
  const handleConflictRefreshKeepDraft = useCallback(async () => {
    if (conflictRefreshing || saveInFlightRef.current) return;
    const gen = ++prefFetchGenRef.current;
    const expectedSession = activeSessionRef.current;
    setConflictRefreshing(true);
    setSaveError('');
    setSaveErrorField(undefined);
    try {
      const res = await api.getGraduateResumePreferences(profile.id, localeRef.current);
      if (prefFetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      const serverEffective = resolveEffectiveResumePreferences(res.preferences).effective;
      savedBaselineRef.current = serverEffective;
      baselineUpdatedAtRef.current = res.updated_at;
      setSavedBaseline(serverEffective);

      if (res.status === 'future_version') {
        clearPrivateReferencesMemory();
        draftRef.current = serverEffective;
        setDraft(serverEffective);
        prefLoadStateRef.current = 'future_version';
        setPrefLoadState('future_version');
        saveStateRef.current = 'idle';
        setSaveState('idle');
        setConflictResolvedNotice(false);
        return;
      }

      // Preserve user's draft untouched on top of the refreshed server baseline
      prefLoadStateRef.current = res.status;
      setPrefLoadState(res.status);
      saveStateRef.current = 'idle';
      setSaveState('idle');
      setConflictResolvedNotice(true);
    } catch {
      if (prefFetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      // Preserve draft and keep conflict banner visible so user can retry safely
      setSaveError(TRANSLATIONS[localeRef.current].resumeBuilder.prefsLoadErrorTitle);
    } finally {
      if (activeSessionRef.current === expectedSession) {
        setConflictRefreshing(false);
      }
    }
  }, [profile.id, conflictRefreshing, clearPrivateReferencesMemory]);

  // Conflict recovery Option 2: Explicitly load latest server design and discard conflicting draft
  const handleConflictLoadLatest = useCallback(async () => {
    if (conflictRefreshing || saveInFlightRef.current) return;
    invalidateActivePdfExports({ markCancelledIfGenerating: true, revokeUrls: true });
    clearPrivateReferencesMemory();
    await loadResumePreferences();
  }, [
    conflictRefreshing,
    clearPrivateReferencesMemory,
    invalidateActivePdfExports,
    loadResumePreferences,
  ]);

  const handleSavePreferences = useCallback(async (): Promise<ResumeSaveOutcome> => {
    if (prefLoadStateRef.current === 'loading') {
      return { canNavigate: false, reason: 'loading' };
    }
    if (prefLoadStateRef.current === 'error') {
      return { canNavigate: false, reason: 'load_error' };
    }
    if (prefLoadStateRef.current === 'future_version') {
      return { canNavigate: false, reason: 'future_version' };
    }
    if (saveStateRef.current === 'conflict') {
      return { canNavigate: false, reason: 'conflict' };
    }
    if (saveInFlightRef.current) {
      return { canNavigate: false, reason: 'save_failed' };
    }

    const expectedSession = activeSessionRef.current;
    const submitted = resolveEffectiveResumePreferences(draftRef.current).effective;
    const expectedUpdatedAt = baselineUpdatedAtRef.current;

    saveInFlightRef.current = true;
    saveStateRef.current = 'saving';
    setSaveState('saving');
    setSaveError('');
    setSaveErrorField(undefined);
    setNewerEditsNotice(false);
    setConflictResolvedNotice(false);

    try {
      const res = await api.patchGraduateResumePreferences(
        profile.id,
        submitted,
        expectedUpdatedAt
      );
      if (activeSessionRef.current !== expectedSession) {
        return { canNavigate: false, reason: 'session_invalidated' };
      }

      const currentEffective = resolveEffectiveResumePreferences(draftRef.current).effective;
      const recon = reconcileResumePreferenceSave(submitted, currentEffective, res.preferences);

      savedBaselineRef.current = recon.nextBaseline;
      draftRef.current = recon.nextDraft;
      baselineUpdatedAtRef.current = res.updated_at;
      setSavedBaseline(recon.nextBaseline);
      setDraft(recon.nextDraft);
      prefLoadStateRef.current = 'saved';
      setPrefLoadState('saved');

      if (recon.hasNewerUnsavedEdits) {
        saveStateRef.current = 'idle';
        setSaveState('idle');
        setNewerEditsNotice(true);
        return { canNavigate: false, reason: 'newer_edits_remain' };
      }

      saveStateRef.current = 'saved';
      setSaveState('saved');
      setNewerEditsNotice(false);
      return { canNavigate: true, reason: 'saved' };
    } catch (err) {
      if (activeSessionRef.current !== expectedSession) {
        return { canNavigate: false, reason: 'session_invalidated' };
      }
      if (err instanceof ApiError && err.status === 409) {
        if (err.code === 'future_version' || err.field === 'resume_preferences.schema_version') {
          clearPrivateReferencesMemory();
          prefLoadStateRef.current = 'future_version';
          setPrefLoadState('future_version');
          saveStateRef.current = 'idle';
          setSaveState('idle');
          setSaveError('');
          setSaveErrorField(undefined);
          return { canNavigate: false, reason: 'future_version' };
        }
        // Concurrent update conflict: preserve unsaved draft and require safe reload before saving
        const conflictMsg = localizeErrorMessage(err.message, localeRef.current);
        saveStateRef.current = 'conflict';
        setSaveState('conflict');
        setSaveError(conflictMsg);
        setSaveErrorField(undefined);
        return { canNavigate: false, reason: 'conflict', message: conflictMsg };
      }
      const errMsg =
        err instanceof ApiError
          ? localizeErrorMessage(err.message, localeRef.current)
          : TRANSLATIONS[localeRef.current].resumeBuilder.statusSaveFailed;
      saveStateRef.current = 'error';
      setSaveState('error');
      setSaveError(errMsg);
      setSaveErrorField(err instanceof ApiError ? err.field : undefined);
      return {
        canNavigate: false,
        reason: 'save_failed',
        message: errMsg,
        expired: err instanceof ApiError && err.status === 401,
      };
    } finally {
      if (activeSessionRef.current === expectedSession) {
        saveInFlightRef.current = false;
      }
    }
  }, [profile.id, clearPrivateReferencesMemory]);

  // Expose live synchronous handle to GraduatePortal for navigation guards
  useEffect(() => {
    if (!builderHandleRef) return;
    builderHandleRef.current = {
      hasUnsavedChanges: () => {
        if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) {
          return false;
        }
        const liveDraft = resolveEffectiveResumePreferences(draftRef.current).effective;
        const liveBase = resolveEffectiveResumePreferences(savedBaselineRef.current).effective;
        return !areResumePreferencesEqual(liveDraft, liveBase);
      },
      canSavePreferences: () => {
        return (
          isPreferenceEditableLoadState(prefLoadStateRef.current) &&
          saveStateRef.current !== 'conflict' &&
          !saveInFlightRef.current
        );
      },
      savePreferences: handleSavePreferences,
      discardChanges: handleDiscardChanges,
    };
    return () => {
      if (builderHandleRef.current) {
        builderHandleRef.current = null;
      }
    };
  }, [builderHandleRef, handleSavePreferences, handleDiscardChanges]);

  // Document data uses the INDEPENDENT resume document language (effectivePrefs.language)
  const docData = useMemo(
    () =>
      buildSafeResumeDocumentData(
        profile,
        extStatus === 'ready' ? extendedFields : null,
        effectivePrefs.language
      ),
    [profile, extendedFields, extStatus, effectivePrefs.language]
  );

  // Project verified printable references strictly from confirmed in-memory array
  const referenceProjection = useMemo(() => {
    if (
      !refSessionConfirmed ||
      !effectivePrefs.section_visibility.references ||
      effectivePrefs.reference_display_mode !== 'show_details' ||
      refLoadState !== 'ready'
    ) {
      return { printable: [], excludedCount: 0 };
    }
    return projectVerifiedPrintableReferences(privateReferences);
  }, [
    refSessionConfirmed,
    effectivePrefs.section_visibility.references,
    effectivePrefs.reference_display_mode,
    refLoadState,
    privateReferences,
  ]);

  const referenceDisplayState: EffectiveReferenceDisplayState = useMemo(() => {
    if (
      !effectivePrefs.section_visibility.references ||
      effectivePrefs.reference_display_mode === 'hidden'
    ) {
      return 'hidden';
    }
    if (
      effectivePrefs.reference_display_mode === 'show_details' &&
      refSessionConfirmed &&
      refLoadState === 'ready' &&
      referenceProjection.printable.length > 0
    ) {
      return 'details';
    }
    return 'upon_request';
  }, [
    effectivePrefs.section_visibility.references,
    effectivePrefs.reference_display_mode,
    refSessionConfirmed,
    refLoadState,
    referenceProjection.printable.length,
  ]);

  const isRefLoading =
    effectivePrefs.section_visibility.references &&
    effectivePrefs.reference_display_mode === 'show_details' &&
    refSessionConfirmed &&
    refLoadState === 'loading';

  const isRefError =
    effectivePrefs.section_visibility.references &&
    effectivePrefs.reference_display_mode === 'show_details' &&
    refSessionConfirmed &&
    refLoadState === 'error';

  // Shared complete-document eligibility guard for both native Print and direct Download PDF
  const exportEligibility = useMemo(
    () =>
      evaluateResumeExportEligibility({
        extStatus,
        prefLoadState,
        isRefLoading,
        isRefError,
        hasAnyProfileContent: docData.hasAnyProfileContent,
        hasValidSession: Boolean(profile.id),
      }),
    [extStatus, prefLoadState, isRefLoading, isRefError, docData.hasAnyProfileContent, profile.id]
  );

  const isCompleteReady = exportEligibility.isCompleteForPrint;
  const canPrint = exportEligibility.canPrint;
  const canDownloadPdf = exportEligibility.canDownloadPdf;
  const isPdfGenerating = pdfExportState === 'generating';
  const pdfDisabledReasonText = exportEligibility.pdfBlockReason
    ? rb.pdfBlockedReasons[exportEligibility.pdfBlockReason]
    : '';

  // Keep live fingerprints current for race-safe async PDF delivery checks
  settingsFingerprintRef.current = buildPdfSettingsFingerprint(effectivePrefs);
  refFingerprintRef.current = buildPdfReferenceFingerprint(
    referenceDisplayState,
    refSessionConfirmed,
    referenceProjection.printable.length
  );
  profileFingerprintRef.current = buildPdfProfileFingerprint(docData);

  const visibleSections = useMemo(
    () =>
      getVisibleResumeSections(
        docData,
        effectivePrefs.section_order,
        referenceDisplayState,
        referenceProjection.printable.length,
        effectivePrefs.section_visibility
      ),
    [
      docData,
      effectivePrefs.section_order,
      effectivePrefs.section_visibility,
      referenceDisplayState,
      referenceProjection.printable.length,
    ]
  );

  const allSectionsHidden = docData.hasAnyProfileContent && visibleSections.length === 0;

  const handlePrint = () => {
    if (!canPrint) return;
    window.print();
  };

  const handleDownloadPdf = useCallback(async () => {
    if (!canDownloadPdf || pdfInFlightRef.current) return;

    const requestId = ++pdfRequestIdRef.current;
    const snapshot: ResumePdfExportSnapshot = {
      sessionKey: activeSessionRef.current,
      requestId,
      settingsFingerprint: settingsFingerprintRef.current,
      referenceFingerprint: refFingerprintRef.current,
      profileFingerprint: profileFingerprintRef.current,
    };

    pdfInFlightRef.current = true;
    setPdfExportState('generating');
    setPdfErrorMsg('');

    try {
      // Pure client-side projection from current effective preview state — ZERO network saves or /references fetches
      const model = prepareResumePdfDocumentModel({
        data: docData,
        preferences: effectivePrefs,
        referenceDisplayState,
        printableReferences:
          referenceDisplayState === 'details' ? referenceProjection.printable : [],
      });

      // Lazy-load @react-pdf/renderer bundle chunk only on first PDF download
      const {
        generateResumePdfBlob,
        triggerBrowserPdfDownload,
        PdfUnsupportedCharactersError,
      } = await import('./pdf/generateResumePdf');

      // Re-verify snapshot before rendering in case user switched account/settings while chunk loaded
      if (
        !isMountedRef.current ||
        !isPdfExportSnapshotCurrent(snapshot, {
          sessionKey: activeSessionRef.current,
          latestRequestId: pdfRequestIdRef.current,
          settingsFingerprint: settingsFingerprintRef.current,
          referenceFingerprint: refFingerprintRef.current,
          profileFingerprint: profileFingerprintRef.current,
        })
      ) {
        return;
      }

      let generated;
      try {
        generated = await generateResumePdfBlob(model);
      } catch (genErr) {
        if (genErr instanceof PdfUnsupportedCharactersError) {
          throw genErr;
        }
        throw genErr;
      }

      // Re-verify snapshot AFTER async generation before delivering Blob
      if (
        !isMountedRef.current ||
        !isPdfExportSnapshotCurrent(snapshot, {
          sessionKey: activeSessionRef.current,
          latestRequestId: pdfRequestIdRef.current,
          settingsFingerprint: settingsFingerprintRef.current,
          referenceFingerprint: refFingerprintRef.current,
          profileFingerprint: profileFingerprintRef.current,
        })
      ) {
        return;
      }

      const handle = triggerBrowserPdfDownload(generated.blob, generated.filename);
      activeDownloadHandlesRef.current.push(handle);
      pdfInFlightRef.current = false;
      setPdfLastFilename(generated.filename);
      setPdfExportState('initiated');
    } catch (err) {
      if (
        !isMountedRef.current ||
        activeSessionRef.current !== snapshot.sessionKey ||
        pdfRequestIdRef.current !== snapshot.requestId
      ) {
        return;
      }
      pdfInFlightRef.current = false;
      const currentRb = TRANSLATIONS[localeRef.current].resumeBuilder;
      if (err instanceof Error && err.name === 'PdfUnsupportedCharactersError') {
        const chars =
          'unsupportedCharacters' in err && Array.isArray((err as { unsupportedCharacters: string[] }).unsupportedCharacters)
            ? (err as { unsupportedCharacters: string[] }).unsupportedCharacters.slice(0, 6).join(' ')
            : '';
        setPdfErrorMsg(
          interpolate(currentRb.downloadPdfUnsupportedCharsBody, { chars })
        );
      } else {
        setPdfErrorMsg(currentRb.downloadPdfErrorBody);
      }
      setPdfExportState('error');
    }
  }, [canDownloadPdf, docData, effectivePrefs, referenceDisplayState, referenceProjection.printable]);

  return (
    <div className="space-y-6">
      {/* Header & Primary Controls (Preserves Product Tour anchor) */}
      <div
        data-tour="grad-resume-section"
        className="no-print flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#008278]">{rb.kicker}</p>
          <h1 className="mt-1 text-2xl font-bold text-[#102536] sm:text-3xl">{rb.title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#475569]">{rb.subtitle}</p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            {rb.editProfileBtn}
          </button>
          <button
            type="button"
            data-action="print-resume"
            onClick={handlePrint}
            disabled={!canPrint}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#0D2942] bg-white px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#F1F5F9] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{rb.printBtn}</span>
          </button>
          <button
            type="button"
            data-action="download-resume-pdf"
            data-pdf-export-state={pdfExportState}
            onClick={() => void handleDownloadPdf()}
            disabled={!canDownloadPdf || isPdfGenerating}
            aria-busy={isPdfGenerating}
            aria-describedby={!canDownloadPdf && pdfDisabledReasonText ? 'pdf-download-blocked-reason' : undefined}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isPdfGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isPdfGenerating ? rb.downloadingPdfBtn : rb.downloadPdfBtn}</span>
          </button>
        </div>
      </div>

      {/* Screen-reader accessible reason when Download PDF is disabled */}
      {!canDownloadPdf && pdfDisabledReasonText && (
        <p id="pdf-download-blocked-reason" className="sr-only">
          {pdfDisabledReasonText}
        </p>
      )}

      {/* Direct PDF Export Status / Error Feedback Banners */}
      {pdfExportState === 'initiated' && pdfLastFilename && (
        <div
          role="status"
          aria-live="polite"
          data-pdf-status-banner="initiated"
          className="no-print flex items-start gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-relaxed">
            {interpolate(rb.downloadPdfInitiated, { filename: pdfLastFilename })}
          </span>
        </div>
      )}

      {pdfExportState === 'cancelled' && (
        <div
          role="status"
          aria-live="polite"
          data-pdf-status-banner="cancelled"
          className="no-print flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-relaxed">{rb.downloadPdfCancelledNotice}</span>
        </div>
      )}

      {pdfExportState === 'error' && (
        <div
          role="alert"
          data-pdf-status-banner="error"
          className="no-print rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-2.5 text-xs text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <p className="font-bold text-sm text-[#991B1B]">{rb.downloadPdfErrorTitle}</p>
              <p className="leading-relaxed text-[#7F1D1D]">
                {pdfErrorMsg || rb.downloadPdfErrorBody}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              data-action="retry-download-resume-pdf"
              disabled={!canDownloadPdf || isPdfGenerating}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0D2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.retryDownloadPdfBtn}</span>
            </button>
            {canPrint && (
              <button
                type="button"
                data-action="fallback-print-resume"
                onClick={handlePrint}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{rb.usePrintFallbackBtn}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Template Selector (Disabled via real disabled attributes while loading, errored, or future-version) */}
      <ResumeTemplateSelector
        selectedTemplate={effectivePrefs.template_id}
        onSelectTemplate={handleSelectTemplate}
        locale={locale}
        disabled={!isPreferenceEditableLoadState(prefLoadState)}
      />

      {/* Print-only bilingual safeguard when native print (Ctrl+P) is invoked before complete load */}
      {!isCompleteReady && (
        <section
          data-print-incomplete-notice="true"
          className="hidden print:block resume-incomplete-print-notice rounded-none border-2 border-[#0D2942] bg-white p-6 text-[#0D2942]"
        >
          <h2 className="text-lg font-bold text-[#0D2942]">{rb.printIncompleteTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#1E293B]">
            {isRefError || isRefLoading
              ? rb.printIncompleteReferencesBody
              : extStatus === 'loading'
              ? rb.printIncompleteLoadingBody
              : rb.printIncompleteBody}
          </p>
        </section>
      )}

      {/* Workspace Grid: Customiser Panel (Left / Top) + Live Preview Canvas (Right / Below) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_minmax(0,1fr)] items-start print:block">
        <ResumeCustomiserPanel
          locale={locale}
          effectiveResult={effectiveResult}
          docData={docData}
          isDirty={isDirty}
          prefLoadState={prefLoadState}
          saveState={saveState}
          saveError={saveError}
          saveErrorField={saveErrorField}
          newerEditsNotice={newerEditsNotice}
          conflictRefreshing={conflictRefreshing}
          conflictResolvedNotice={conflictResolvedNotice}
          refSessionConfirmed={refSessionConfirmed}
          refLoadState={refLoadState}
          refLoadError={refLoadError}
          printableRefCount={referenceProjection.printable.length}
          excludedRefCount={referenceProjection.excludedCount}
          onUpdateDraft={updateDraft}
          onSelectReferenceMode={handleSelectReferenceMode}
          onOpenRefConfirmModal={() => {
            if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
            setRefConfirmModalOpen(true);
          }}
          onRetryReferences={() => void loadPrivateReferences()}
          onResetSectionOrder={handleResetSectionOrder}
          onRequestResetDefaults={() => {
            if (!isPreferenceEditableLoadState(prefLoadStateRef.current)) return;
            setResetModalOpen(true);
          }}
          onSave={() => void handleSavePreferences()}
          onDiscard={handleDiscardChanges}
          onRetryLoadPrefs={() => void loadResumePreferences()}
          onConflictRefreshKeepDraft={() => void handleConflictRefreshKeepDraft()}
          onConflictLoadLatest={() => void handleConflictLoadLatest()}
        />

        <div className="min-w-0 space-y-4">
          {/* Extended Profile Loading State */}
          {extStatus === 'loading' && (
            <div
              role="status"
              aria-live="polite"
              className="no-print flex items-center gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-6 text-sm text-[#475569]"
            >
              <Loader2
                className="h-5 w-5 animate-spin text-[#008278] shrink-0"
                aria-hidden="true"
              />
              <span>{rb.loadingExtended}</span>
            </div>
          )}

          {/* Honest Extended Profile Error State with Retry & Guarded Partial Fallback */}
          {extStatus === 'error' && (
            <div
              role="alert"
              className="no-print rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <h2 className="text-sm font-bold text-[#991B1B]">{rb.extendedErrorTitle}</h2>
                  <p className="text-sm text-[#7F1D1D] leading-relaxed">{rb.extendedErrorBody}</p>
                  {extErrorMsg && extErrorMsg !== rb.extendedErrorBody && (
                    <p className="text-xs text-[#991B1B]/90">{extErrorMsg}</p>
                  )}
                  <p className="text-xs font-medium text-[#7F1D1D] pt-1">
                    {rb.printBlockedErrorHint}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void loadExtendedProfile()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{rb.retryBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPartialFallback((prev) => !prev)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  {showPartialFallback ? rb.hidePartialPreviewBtn : rb.showPartialPreviewBtn}
                </button>
              </div>
            </div>
          )}

          {/* Incomplete Extended Preview Warning Banner */}
          {extStatus === 'error' && showPartialFallback && (
            <div
              role="status"
              className="no-print rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]"
            >
              {rb.partialPreviewBanner}
            </div>
          )}

          {/* Unsaved Draft Print Clarification Banner */}
          {isDirty && isCompleteReady && docData.hasAnyProfileContent && (
            <div
              role="status"
              data-unsaved-print-note="true"
              className="no-print flex items-start gap-2.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed">{rb.unsavedDraftPrintNotice}</span>
            </div>
          )}

          {/* All Sections Hidden Helpful Warning */}
          {allSectionsHidden && (isCompleteReady || (extStatus === 'error' && showPartialFallback)) && (
            <div
              role="status"
              data-all-sections-hidden="true"
              className="no-print rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] space-y-1"
            >
              <p className="font-bold">{rb.allSectionsHiddenTitle}</p>
              <p className="leading-relaxed">{rb.allSectionsHiddenBody}</p>
            </div>
          )}

          {/* Live Preview or Empty Profile Guidance */}
          {(extStatus === 'ready' || (extStatus === 'error' && showPartialFallback)) && (
            <>
              {!docData.hasAnyProfileContent ? (
                <section className="no-print rounded-2xl border border-[#DFE5EB] bg-white p-8 text-center space-y-3">
                  <FileText className="mx-auto h-8 w-8 text-[#008278]" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-[#102536]">{rb.emptyProfileTitle}</h2>
                  <p className="mx-auto max-w-md text-sm text-[#475569] leading-relaxed">
                    {rb.emptyProfileBody}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                    >
                      {rb.goToProfileBtn}
                    </button>
                  </div>
                </section>
              ) : (
                <div className="space-y-3">
                  <ResumePreview
                    effectivePrefs={effectivePrefs}
                    data={docData}
                    uiLocale={locale}
                    printableReferences={referenceProjection.printable}
                    referenceDisplayState={referenceDisplayState}
                    isIncompletePreview={!isCompleteReady}
                  />

                  <div className="no-print flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs text-[#607080] px-1">
                    <span>{rb.printHint}</span>
                    <span className="inline-flex items-center gap-1.5 text-[#475569]">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-[#008278]"
                        aria-hidden="true"
                      />
                      <span>{rb.referencesNotice}</span>
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Current-Session Private Reference Disclosure Confirmation Modal */}
      <ReferenceDisclosureModal
        open={refConfirmModalOpen}
        locale={locale}
        onCancel={() => setRefConfirmModalOpen(false)}
        onConfirm={handleConfirmRefDisclosure}
      />

      {/* Reset to Template Defaults Confirmation Modal */}
      <ResetTemplateDefaultsModal
        open={resetModalOpen}
        locale={locale}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmResetDefaults}
      />
    </div>
  );
}
