import { BriefcaseBusiness } from 'lucide-react';
import { Notice, Select, Summary, useRecruitment } from './recruitment/common';
import { Recruitment } from './recruitment/Recruitment';
import { ReferralPanel } from './recruitment/Review';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PortalTourState, TourNavigationRequest } from './ProductTour';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  Compass,
  FileText,
  HelpCircle,
  Home,
  Inbox,
  Loader2,
  LogOut,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/apiClient';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  getEmploymentStatusOptionCopy,
  interpolate,
  localizeErrorMessage,
  type Locale,
} from '../shared/i18n';
import {
  EMPLOYMENT_STATUS_OPTIONS,
  getFirstName,
  getProfileChecklist,
} from '../shared/logic';
import type {
  EmploymentStatus,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  Referral,
  UserRole,
} from '../shared/types';
import {
  DemoModeBanner,
  EmptyState,
  EmploymentStatusLabel,
  ErrorAlert,
  InlineFieldError,
  LanguageToggle,
  LoadingPanel,
  PortalSocialFooter,
  ReferralTimeline,
  SaharaBrandMark,
  SaharaLogoEmblem,
  StorageStatusNote,
  SuccessBanner,
  TermHint,
  VerificationStatusLabel,
  focusFieldById,
} from './SharedUI';
import {
  GraduateProfileEditor,
  type GraduateProfileEditorHandle,
  type ProfileEditorSectionId,
} from './GraduateProfileEditor';
import { ResumeBuilder, type ResumeBuilderHandle } from './resume/ResumeBuilder';
import { useModalFocusTrap } from '../lib/useModalFocusTrap';

function mapLegacySubTabToSection(subTab: string | undefined): ProfileEditorSectionId | null {
  if (!subTab) return null;
  if (subTab === 'education') return 'academic';
  if (subTab === 'experience') return 'work';
  if (
    subTab === 'personal' ||
    subTab === 'academic' ||
    subTab === 'preferences' ||
    subTab === 'work' ||
    subTab === 'projects' ||
    subTab === 'activities' ||
    subTab === 'skills' ||
    subTab === 'links' ||
    subTab === 'references'
  ) {
    return subTab;
  }
  return null;
}

type GradTab = 'home' | 'profile' | 'status' | 'referrals' | 'resume' | 'help' | 'recruitment';

type NavGuardActionResult = { ok: boolean; error?: string; expired?: boolean } | void;

interface PendingNavGuard {
  kind: 'navigate' | 'switch_role' | 'reset_demo' | 'exit_demo';
  targetRole?: UserRole;
  action: () => Promise<NavGuardActionResult> | NavGuardActionResult;
}

interface NavGuardBlockState {
  kind:
    | 'unfinished_entry'
    | 'validation'
    | 'save_failed'
    | 'newer_edits'
    | 'switch_failed'
    | 'session_expired';
  message: string;
  savedAlready?: boolean;
  focusTarget?: 'editor' | 'status';
}

interface GraduatePortalProps {
  user: PublicUser;
  initialProfile: GraduateProfile | null;
  health: HealthResponse;
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  onOpenTour: () => void;
  onTourStateChange?: (state: PortalTourState) => void;
  onLogout: () => void;
  onSwitchDemoRole?: (role: UserRole) => Promise<NavGuardActionResult> | NavGuardActionResult;
  onResetDemo?: () => Promise<NavGuardActionResult> | NavGuardActionResult;
  demoVersion?: number;
  demoBusy?: boolean;
  demoNotice?: string;
  onDismissDemoNotice?: () => void;
}

export function GraduatePortal({
  user,
  initialProfile,
  health,
  locale,
  onLocaleChange,
  onOpenTour,
  onTourStateChange,
  onLogout: signOut,
  onSwitchDemoRole,
  onResetDemo,
  demoVersion = 0,
  demoBusy = false,
  demoNotice = '',
  onDismissDemoNotice,
}: GraduatePortalProps) {
  const isDemoSession = Boolean(user.is_demo);
  const t = TRANSLATIONS[locale];
  const g = t.gradPortal;
  const pe = t.profileEditor;

  const [activeTab, setActiveTab] = useState<GradTab>('home');
  const [profileSaveVersion, setProfileSaveVersion] = useState(0);
  const [profile, setProfile] = useState<GraduateProfile | null>(initialProfile);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Profile editor & resume customiser navigation, imperative handles & dirty tracking
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileHasUnfinishedEntry, setProfileHasUnfinishedEntry] = useState(false);
  const [editorSectionDialogOpen, setEditorSectionDialogOpen] = useState(false);
  const [resumeDirty, setResumeDirty] = useState(false);
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [profileSection, setProfileSection] = useState<ProfileEditorSectionId>('personal');
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(true);
  const [pendingNavGuard, setPendingNavGuard] = useState<PendingNavGuard | null>(null);
  const [navGuardPhase, setNavGuardPhase] = useState<'idle' | 'saving' | 'switching'>('idle');
  const [navGuardBlock, setNavGuardBlock] = useState<NavGuardBlockState | null>(null);
  const navGuardSaving = navGuardPhase !== 'idle';

  const editorHandleRef = useRef<GraduateProfileEditorHandle | null>(null);
  const resumeHandleRef = useRef<ResumeBuilderHandle | null>(null);
  const loadGenRef = useRef<number>(0);
  const portalSessionGenRef = useRef<number>(0);
  const navGuardSavingRef = useRef<boolean>(false);
  const profileDirtyRef = useRef<boolean>(false);
  const profileHasUnfinishedEntryRef = useRef<boolean>(false);
  const resumeDirtyRef = useRef<boolean>(false);
  const navGuardDialogRef = useRef<HTMLDivElement | null>(null);
  const navGuardStayBtnRef = useRef<HTMLButtonElement | null>(null);
  const navGuardRestoreFocusRef = useRef<boolean>(true);

  // Employment status state
  const [selectedStatus, setSelectedStatus] = useState<EmploymentStatus>(
    initialProfile?.employment_status || ''
  );
  const selectedStatusRef = useRef<EmploymentStatus>(initialProfile?.employment_status || '');
  const savedEmploymentStatusRef = useRef<EmploymentStatus | null>(
    initialProfile ? initialProfile.employment_status || '' : null
  );
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState('');
  const [statusError, setStatusError] = useState('');
  const [statusSelectionError, setStatusSelectionError] = useState(false);

  // Settings saving
  const [sharingSaving, setSharingSaving] = useState(false);
  const [sharingMessage, setSharingMessage] = useState('');
  const [sharingError, setSharingError] = useState('');
  const [returnToReferralsAfterPrivacy, setReturnToReferralsAfterPrivacy] = useState(false);
  const privacySectionRef = useRef<HTMLElement | null>(null);

  const openPrivacySettingsFromReferrals = () => {
    setReturnToReferralsAfterPrivacy(true);
    setActiveTab('help');
    window.setTimeout(() => {
      const el = privacySectionRef.current;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.focus({ preventScroll: true });
      }
    }, 40);
  };

  // Invalidate any pending save / navigation callbacks on session switch, demo reset, or unmount
  useEffect(() => {
    portalSessionGenRef.current += 1;
    navGuardSavingRef.current = false;
    setNavGuardPhase('idle');
    setNavGuardBlock(null);
    setPendingNavGuard(null);
    resumeDirtyRef.current = false;
    setResumeDirty(false);
    setResumeModalOpen(false);
    setProfileSaveVersion((v) => v + 1);
    return () => {
      portalSessionGenRef.current += 1;
    };
  }, [user.id, demoVersion]);

  const loadData = useCallback(async () => {
    const gen = ++loadGenRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const [grads, refs] = await Promise.all([api.listGraduates(), api.listReferrals()]);
      if (loadGenRef.current !== gen) return;
      const own = grads[0] || initialProfile;
      const ownStatus = own?.employment_status || '';
      setProfile(own);
      savedEmploymentStatusRef.current = own ? ownStatus : null;
      selectedStatusRef.current = ownStatus;
      setSelectedStatus(ownStatus);
      setStatusSelectionError(false);
      setReferrals(refs);
    } catch (err) {
      if (loadGenRef.current !== gen) return;
      setLoadError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.loadError
      );
    } finally {
      if (loadGenRef.current === gen) {
        setLoading(false);
      }
    }
  }, [initialProfile, locale, g.loadError]);

  useEffect(() => {
    void loadData();
    return () => {
      loadGenRef.current += 1;
    };
    // Run on mount / portal key remount only so locale switches never reload or discard edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProfileDirtyChange = useCallback((dirty: boolean) => {
    profileDirtyRef.current = dirty;
    setProfileDirty(dirty);
  }, []);

  const handleProfileUnfinishedEntryChange = useCallback((hasUnfinished: boolean) => {
    profileHasUnfinishedEntryRef.current = hasUnfinished;
    setProfileHasUnfinishedEntry(hasUnfinished);
  }, []);

  const handleResumeDirtyChange = useCallback((dirty: boolean) => {
    resumeDirtyRef.current = dirty;
    setResumeDirty(dirty);
  }, []);

  const statusDirty = Boolean(profile && selectedStatus !== (profile.employment_status || ''));
  const hasUnsavedGradChanges =
    profileDirty || profileHasUnfinishedEntry || statusDirty || resumeDirty;

  const activeTabRef = useRef<GradTab>(activeTab);
  activeTabRef.current = activeTab;

  const hasUnsavedChangesLive = useCallback(() => {
    const liveProfileDirty =
      activeTabRef.current === 'profile' && editorHandleRef.current
        ? editorHandleRef.current.hasUnsavedChanges() ||
          editorHandleRef.current.hasUnfinishedEntry()
        : profileDirtyRef.current || profileHasUnfinishedEntryRef.current;
    const liveResumeDirty =
      activeTabRef.current === 'resume' && resumeHandleRef.current
        ? resumeHandleRef.current.hasUnsavedChanges()
        : resumeDirtyRef.current;
    const liveStatusDirty = Boolean(
      savedEmploymentStatusRef.current !== null &&
        selectedStatusRef.current !== savedEmploymentStatusRef.current
    );
    return liveProfileDirty || liveResumeDirty || liveStatusDirty;
  }, []);

  const closeNavGuardAndFocusTarget = useCallback((focusTarget?: 'editor' | 'status') => {
    if (navGuardSavingRef.current) return;
    const shouldFocusEditor =
      focusTarget === 'editor' ||
      (activeTabRef.current === 'profile' && Boolean(editorHandleRef.current?.hasUnfinishedEntry()));
    const shouldFocusStatus = focusTarget === 'status';
    navGuardRestoreFocusRef.current = !(shouldFocusEditor || shouldFocusStatus);
    setNavGuardBlock(null);
    setPendingNavGuard(null);
    if (shouldFocusEditor) {
      window.setTimeout(() => {
        editorHandleRef.current?.focusBlockedTarget();
      }, 30);
    } else if (shouldFocusStatus) {
      window.setTimeout(() => {
        focusFieldById('grad-status-radiogroup');
      }, 30);
    }
  }, []);

  const dismissNavGuardDialog = useCallback(() => {
    closeNavGuardAndFocusTarget(navGuardBlock?.focusTarget);
  }, [closeNavGuardAndFocusTarget, navGuardBlock?.focusTarget]);

  useModalFocusTrap({
    open: Boolean(pendingNavGuard),
    dialogRef: navGuardDialogRef,
    initialFocusRef: navGuardStayBtnRef,
    onDismiss: dismissNavGuardDialog,
    disableDismiss: navGuardSaving,
    shouldRestoreFocusRef: navGuardRestoreFocusRef,
  });

  const requestGuardedAction = useCallback(
    (
      action: () => Promise<NavGuardActionResult> | NavGuardActionResult,
      meta: { kind?: PendingNavGuard['kind']; targetRole?: UserRole } = {}
    ) => {
      if (navGuardSavingRef.current || demoBusy) return;
      const kind = meta.kind || 'navigate';
      if (hasUnsavedChangesLive()) {
        navGuardRestoreFocusRef.current = true;
        setNavGuardBlock(null);
        setPendingNavGuard({ kind, targetRole: meta.targetRole, action });
        return;
      }
      void action();
    },
    [hasUnsavedChangesLive, demoBusy]
  );

  const navigateToTab = useCallback(
    (nextTab: GradTab, nextSection?: ProfileEditorSectionId) => {
      if (navGuardSavingRef.current) return;
      const perform = () => {
        setReturnToReferralsAfterPrivacy(false);
        if (nextSection) setProfileSection(nextSection);
        setActiveTab(nextTab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      if (nextTab === activeTabRef.current && !nextSection) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // UX-5C-005: Always delegate in-editor section transitions to the editor guard
      if (nextTab === activeTabRef.current && nextTab === 'profile') {
        if (nextSection) {
          if (editorHandleRef.current) {
            editorHandleRef.current.requestSectionChange(nextSection);
          } else {
            setProfileSection(nextSection);
          }
        }
        return;
      }
      requestGuardedAction(perform);
    },
    [requestGuardedAction]
  );

  // Protect browser refresh / tab close when unsaved changes exist (native beforeunload)
  useEffect(() => {
    if (!hasUnsavedGradChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedGradChanges]);

  const handleTourNavigate = useCallback(
    (req: TourNavigationRequest) => {
      if (navGuardSavingRef.current) return;
      const targetTab: GradTab | null =
        req.tab === 'home' ||
        req.tab === 'profile' ||
        req.tab === 'status' ||
        req.tab === 'referrals' ||
        req.tab === 'resume' ||
        req.tab === 'help'
          ? req.tab
          : null;
      const mapped = mapLegacySubTabToSection(req.subTab);

      // UX-5C-005: In-editor tour section transitions must respect unfinished entry guard
      if ((!targetTab || targetTab === 'profile') && activeTabRef.current === 'profile') {
        if (mapped) {
          if (editorHandleRef.current) {
            editorHandleRef.current.requestSectionChange(mapped);
          } else {
            setProfileSection(mapped);
          }
        }
        return;
      }

      const perform = () => {
        if (targetTab) setActiveTab(targetTab);
        if (mapped) setProfileSection(mapped);
      };

      if (targetTab && targetTab !== activeTabRef.current && hasUnsavedChangesLive()) {
        requestGuardedAction(perform);
        return;
      }
      perform();
    },
    [hasUnsavedChangesLive, requestGuardedAction]
  );

  useEffect(() => {
    onTourStateChange?.({
      role: 'graduate',
      ready: !loading && Boolean(profile),
      activeTab,
      hasActiveModal: Boolean(pendingNavGuard) || editorSectionDialogOpen || resumeModalOpen,
      hasUnsavedChanges: hasUnsavedGradChanges,
      navigate: handleTourNavigate,
    });
  }, [
    onTourStateChange,
    loading,
    profile,
    activeTab,
    pendingNavGuard,
    editorSectionDialogOpen,
    resumeModalOpen,
    hasUnsavedGradChanges,
    handleTourNavigate,
  ]);

  const firstName = getFirstName(profile?.full_name || user.full_name);
  const checklist = getProfileChecklist(profile || {});
  const pendingReferrals = referrals.filter(
    (r) => r.status !== 'Placed' && r.status !== 'Declined'
  );
  const nextIncomplete = checklist.find((item) => !item.completed);
  const nextIncompleteLabel = nextIncomplete
    ? locale === 'bm'
      ? nextIncomplete.labelBm
      : nextIncomplete.labelEn
    : '';

  const navigateFromChecklist = (target: string) => {
    if (target === 'employment') {
      navigateToTab('status');
    } else if (target === 'settings') {
      navigateToTab('help');
    } else {
      const mapped = mapLegacySubTabToSection(target);
      navigateToTab('profile', mapped || 'preferences');
    }
  };

  const handleProfileUpdatedFromEditor = useCallback((saved: GraduateProfile) => {
    setProfile(saved);
    setProfileSaveVersion((v) => v + 1);
    const savedStatus = saved.employment_status || '';
    const prevSavedStatus = savedEmploymentStatusRef.current;
    savedEmploymentStatusRef.current = savedStatus;
    if (prevSavedStatus === null || selectedStatusRef.current === prevSavedStatus) {
      selectedStatusRef.current = savedStatus;
      setSelectedStatus(savedStatus);
    }
  }, []);

  const handleSaveEmploymentStatus = async (): Promise<{
    ok: boolean;
    sessionValid: boolean;
    preservedNewerEdit: boolean;
    errorMessage?: string;
    expired?: boolean;
  }> => {
    if (!profile) return { ok: false, sessionValid: true, preservedNewerEdit: false };
    const startGen = portalSessionGenRef.current;
    const submittedStatus = selectedStatusRef.current;
    setStatusError('');
    setStatusSuccess('');
    if (!submittedStatus) {
      setStatusSelectionError(true);
      focusFieldById('grad-status-radiogroup');
      return {
        ok: false,
        sessionValid: true,
        preservedNewerEdit: false,
        errorMessage: g.statusPickErr,
      };
    }

    setStatusSelectionError(false);
    setStatusSaving(true);
    try {
      const saved = await api.patchGraduate(profile.id, {
        employment_status: submittedStatus,
      });
      if (portalSessionGenRef.current !== startGen) {
        return { ok: false, sessionValid: false, preservedNewerEdit: false };
      }
      const savedStatus = saved.employment_status || '';
      savedEmploymentStatusRef.current = savedStatus;
      setProfile(saved);
      if (selectedStatusRef.current !== submittedStatus) {
        setStatusSuccess(pe.navGuardNewerEditsRemain);
        return { ok: true, sessionValid: true, preservedNewerEdit: true };
      }
      selectedStatusRef.current = savedStatus;
      setSelectedStatus(savedStatus);
      setStatusSuccess(g.statusSavedMsg);
      return { ok: true, sessionValid: true, preservedNewerEdit: false };
    } catch (err) {
      if (portalSessionGenRef.current !== startGen) {
        return { ok: false, sessionValid: false, preservedNewerEdit: false };
      }
      const msg =
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.statusSaveErr;
      setStatusError(msg);
      return {
        ok: false,
        sessionValid: true,
        preservedNewerEdit: false,
        errorMessage: msg,
        expired: err instanceof ApiError && err.status === 401,
      };
    } finally {
      if (portalSessionGenRef.current === startGen) {
        setStatusSaving(false);
      }
    }
  };

  const handleNavGuardSaveAndContinue = async () => {
    if (!pendingNavGuard || navGuardSavingRef.current || demoBusy) return;

    const pending = pendingNavGuard;
    const canRetrySwitchOnly = Boolean(navGuardBlock?.savedAlready) && !hasUnsavedChangesLive();

    if (!canRetrySwitchOnly) {
      if (activeTabRef.current === 'profile' && editorHandleRef.current?.hasUnfinishedEntry()) {
        setNavGuardBlock({
          kind: 'unfinished_entry',
          message: pe.navGuardFinishEntryFirst,
          focusTarget: 'editor',
        });
        return;
      }
      if (
        activeTabRef.current === 'resume' &&
        resumeHandleRef.current &&
        !resumeHandleRef.current.canSavePreferences()
      ) {
        setNavGuardBlock({
          kind: 'save_failed',
          message: pe.navGuardBlockedSaveFailed,
        });
        return;
      }
    }

    const startGen = portalSessionGenRef.current;
    navGuardSavingRef.current = true;
    setNavGuardBlock(null);
    setNavGuardPhase(canRetrySwitchOnly ? 'switching' : 'saving');
    try {
      if (!canRetrySwitchOnly) {
        // 1. Save editor layers (Core, Extended, Private References) and verify post-save live state
        if (activeTabRef.current === 'profile' && editorHandleRef.current) {
          const editorOutcome = await editorHandleRef.current.saveAllDirty();
          if (
            portalSessionGenRef.current !== startGen ||
            editorOutcome.reason === 'session_invalidated'
          ) {
            navGuardRestoreFocusRef.current = false;
            setPendingNavGuard(null);
            return;
          }
          if (!editorOutcome.canNavigate) {
            const blockInfo = editorHandleRef.current.getLastSaveBlockInfo();
            if (blockInfo?.expired) {
              setNavGuardBlock({
                kind: 'session_expired',
                message: blockInfo.message || pe.navGuardSessionExpired,
                focusTarget: 'editor',
              });
            } else if (
              editorOutcome.reason === 'unfinished_entry' ||
              blockInfo?.kind === 'unfinished_entry'
            ) {
              setNavGuardBlock({
                kind: 'unfinished_entry',
                message: blockInfo?.message || pe.navGuardFinishEntryFirst,
                focusTarget: 'editor',
              });
            } else if (
              editorOutcome.reason === 'newer_edits_remain' ||
              editorOutcome.reason === 'dirty_layers_remain'
            ) {
              setNavGuardBlock({
                kind: 'newer_edits',
                message: blockInfo?.message || pe.navGuardNewerEditsRemain,
                focusTarget: 'editor',
              });
            } else if (blockInfo?.kind === 'validation') {
              setNavGuardBlock({
                kind: 'validation',
                message: blockInfo.message || pe.navGuardBlockedValidation,
                focusTarget: 'editor',
              });
            } else {
              setNavGuardBlock({
                kind: 'save_failed',
                message: blockInfo?.message || pe.navGuardBlockedSaveFailed,
                focusTarget: 'editor',
              });
            }
            return;
          }
        }

        // 1b. Save resume preferences if currently on Resume Builder with unsaved changes
        if (activeTabRef.current === 'resume' && resumeHandleRef.current) {
          const resumeOutcome = await resumeHandleRef.current.savePreferences();
          if (
            portalSessionGenRef.current !== startGen ||
            resumeOutcome.reason === 'session_invalidated'
          ) {
            navGuardRestoreFocusRef.current = false;
            setPendingNavGuard(null);
            return;
          }
          if (!resumeOutcome.canNavigate) {
            setNavGuardBlock({
              kind: resumeOutcome.expired
                ? 'session_expired'
                : resumeOutcome.reason === 'newer_edits_remain'
                ? 'newer_edits'
                : 'save_failed',
              message:
                resumeOutcome.message ||
                (resumeOutcome.expired
                  ? pe.navGuardSessionExpired
                  : resumeOutcome.reason === 'newer_edits_remain'
                  ? pe.navGuardNewerEditsRemain
                  : pe.navGuardBlockedSaveFailed),
            });
            return;
          }
        }

        // 2. Save employment status if live status draft differs from saved baseline
        const statusDirtyNow = Boolean(
          savedEmploymentStatusRef.current !== null &&
            selectedStatusRef.current !== savedEmploymentStatusRef.current
        );
        if (statusDirtyNow) {
          const statusRes = await handleSaveEmploymentStatus();
          if (portalSessionGenRef.current !== startGen || !statusRes.sessionValid) {
            navGuardRestoreFocusRef.current = false;
            setPendingNavGuard(null);
            return;
          }
          const statusStillDirty = Boolean(
            savedEmploymentStatusRef.current !== null &&
              selectedStatusRef.current !== savedEmploymentStatusRef.current
          );
          if (!statusRes.ok || statusRes.preservedNewerEdit || statusStillDirty) {
            setNavGuardBlock({
              kind: statusRes.expired
                ? 'session_expired'
                : statusRes.preservedNewerEdit || statusStillDirty
                ? 'newer_edits'
                : 'save_failed',
              message:
                statusRes.errorMessage ||
                (statusRes.expired
                  ? pe.navGuardSessionExpired
                  : statusRes.preservedNewerEdit || statusStillDirty
                  ? pe.navGuardNewerEditsRemain
                  : pe.navGuardBlockedSaveFailed),
              focusTarget: 'status',
            });
            return;
          }
        }

        // 3. Final synchronous post-await verification before continuing
        if (portalSessionGenRef.current !== startGen) {
          navGuardRestoreFocusRef.current = false;
          setPendingNavGuard(null);
          return;
        }
        if (hasUnsavedChangesLive()) {
          setNavGuardBlock({
            kind: 'newer_edits',
            message: pe.navGuardNewerEditsRemain,
            focusTarget: activeTabRef.current === 'profile' ? 'editor' : undefined,
          });
          return;
        }
      }

      // 4. All required writes verified — execute the chosen destination once
      if (pending.kind === 'switch_role' || pending.kind === 'reset_demo') {
        setNavGuardPhase('switching');
      }
      const actionResult = await pending.action();
      if (portalSessionGenRef.current !== startGen) {
        return;
      }
      if (actionResult && actionResult.ok === false) {
        setNavGuardBlock({
          kind: actionResult.expired ? 'session_expired' : 'switch_failed',
          message: actionResult.expired
            ? actionResult.error || pe.navGuardSessionExpired
            : actionResult.error
            ? `${pe.navGuardSwitchFailedAfterSave} (${actionResult.error})`
            : pe.navGuardSwitchFailedAfterSave,
          savedAlready: true,
        });
        return;
      }

      navGuardRestoreFocusRef.current = false;
      setNavGuardBlock(null);
      setPendingNavGuard(null);
    } finally {
      if (portalSessionGenRef.current === startGen) {
        navGuardSavingRef.current = false;
        setNavGuardPhase('idle');
      }
    }
  };

  const handleNavGuardDiscardAndContinue = async () => {
    if (!pendingNavGuard || navGuardSavingRef.current || demoBusy) return;
    const startGen = portalSessionGenRef.current;
    const pending = pendingNavGuard;
    editorHandleRef.current?.discardAllDirty();
    resumeHandleRef.current?.discardChanges();
    profileDirtyRef.current = false;
    profileHasUnfinishedEntryRef.current = false;
    resumeDirtyRef.current = false;
    setProfileDirty(false);
    setProfileHasUnfinishedEntry(false);
    setResumeDirty(false);
    const baselineStatus = savedEmploymentStatusRef.current ?? (profile?.employment_status || '');
    selectedStatusRef.current = baselineStatus;
    setSelectedStatus(baselineStatus);
    setStatusSelectionError(false);

    navGuardSavingRef.current = true;
    setNavGuardBlock(null);
    if (pending.kind === 'switch_role' || pending.kind === 'reset_demo') {
      setNavGuardPhase('switching');
    }
    try {
      const actionResult = await pending.action();
      if (portalSessionGenRef.current !== startGen) {
        return;
      }
      if (actionResult && actionResult.ok === false) {
        setNavGuardBlock({
          kind: actionResult.expired ? 'session_expired' : 'switch_failed',
          message: actionResult.expired
            ? actionResult.error || pe.navGuardSessionExpired
            : actionResult.error || pe.navGuardSwitchFailedAfterSave,
          savedAlready: true,
        });
        return;
      }
      navGuardRestoreFocusRef.current = false;
      setPendingNavGuard(null);
    } finally {
      if (portalSessionGenRef.current === startGen) {
        navGuardSavingRef.current = false;
        setNavGuardPhase('idle');
      }
    }
  };

  const handleToggleEmployerPreview = async (nextVal: boolean) => {
    if (!profile) return;
    setSharingSaving(true);
    setSharingMessage('');
    setSharingError('');
    try {
      const saved = await api.patchGraduate(profile.id, {
        employer_preview_consent: nextVal,
      });
      setProfile(saved);
      setSharingMessage(nextVal ? g.sharingEnabledMsg : g.sharingDisabledMsg);
    } catch (err) {
      setSharingError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.sharingErrMsg
      );
    } finally {
      setSharingSaving(false);
    }
  };

  const desk = useRecruitment(locale, loading ? null : referrals, signOut);
  const { onLogout } = desk;
  const linkedJob=useRef(window.location.hash.match(/^#opportunity=([a-z0-9-]{36})$/i)?.[1]||'');
  const followed=useRef(false);
  useEffect(()=>{
    if(!linkedJob.current||followed.current||!desk.data?.enabled||loading)return;
    followed.current=true;
    navigateToTab('recruitment');
    window.history.replaceState(null,'',window.location.pathname+window.location.search);
  },[desk.data,loading,navigateToTab]);
  useEffect(()=>{if(activeTab==='recruitment'&&followed.current)linkedJob.current='';},[activeTab]);
  const navItems: Array<{
    id: GradTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t.gradNav.home, mobileLabel: desk.l('Home','Utama'), icon: Home },
    { id: 'profile', label: t.gradNav.profile, mobileLabel: t.gradNav.profileShort, icon: User },
    { id: 'status', label: t.gradNav.status, mobileLabel: t.gradNav.statusShort, icon: Briefcase },
    {
      id: 'referrals',
      label: t.gradNav.referrals,
      mobileLabel: t.gradNav.referralsShort,
      icon: Inbox,
    },
    { id: 'resume', label: t.gradNav.resume, mobileLabel: t.gradNav.resumeShort, icon: FileText },
    { id: 'help', label: t.gradNav.help, mobileLabel: t.gradNav.helpShort, icon: HelpCircle },
  ];

  if(desk.data?.enabled) navItems.splice(2,0,{
    id:'recruitment',label:desk.l('Opportunities','Peluang'),mobileLabel:desk.l('Jobs','Kerja'),icon:BriefcaseBusiness
  });
  const mobileBottomTabs = navItems.filter((item) => item.id !== 'help');

  return (
    <div className="role-portal graduate-portal min-h-screen bg-[#F5F7FA] text-[#102536] pb-24 lg:pb-0 print:min-h-0 print:bg-white print:pb-0">
      {isDemoSession && (
        <DemoModeBanner
          locale={locale}
          currentRole={user.role}
          onSwitchDemoRole={
            onSwitchDemoRole
              ? (role) =>
                  requestGuardedAction(() => onSwitchDemoRole(role), {
                    kind: 'switch_role',
                    targetRole: role,
                  })
              : undefined
          }
          onResetDemo={
            desk.data?.isolatedDemo && onResetDemo
              ? () => requestGuardedAction(() => onResetDemo(), { kind: 'reset_demo' })
              : undefined
          }
          onExitDemo={() => requestGuardedAction(onLogout, { kind: 'exit_demo' })}
          demoBusy={demoBusy || navGuardSaving}
          demoNotice={demoNotice}
          onDismissDemoNotice={onDismissDemoNotice}
        />
      )}

      <div className="flex min-h-screen print:block print:min-h-0">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-[#DFE5EB] bg-white p-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
          <div className="space-y-6">
            <SaharaBrandMark variant="dark" locale={locale} showSubtitle onClick={() => navigateToTab('home')} />

            <div className="rounded-xl bg-[#F5F7FA] p-3.5 border border-[#DFE5EB]/80">
              <p className="text-xs font-medium text-[#607080]">{g.portalLabel}</p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#102536]">
                {profile?.full_name || user.full_name}
              </p>
              <p className="truncate text-xs text-[#607080]">{profile?.programme || user.email}</p>
            </div>

            <nav aria-label={g.navAria} className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full min-h-11 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E6F7F5] text-[#0D2942] ring-1 ring-inset ring-[#BEECE8]'
                        : 'text-[#607080] hover:bg-[#F5F7FA] hover:text-[#102536]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-[#008278]' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'referrals' && pendingReferrals.length > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#008278] tabular-nums">
                        {pendingReferrals.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 border-t border-[#DFE5EB] pt-4">
            <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} />
            <StorageStatusNote
              isDemoMode={isDemoSession}
              storageLabel={health.storage_label}
              locale={locale}
            />
            <button
              type="button"
              onClick={onOpenTour}
              className="flex w-full min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#607080] hover:bg-[#F5F7FA] hover:text-[#0D2942] cursor-pointer"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.replayTour}</span>
            </button>
            <button
              type="button"
              onClick={() => requestGuardedAction(onLogout)}
              className="flex w-full min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#607080] hover:bg-red-50 hover:text-[#C24141] cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.signOut}</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Mobile Top Header */}
          <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#DFE5EB] bg-white/95 px-3 py-2.5 backdrop-blur-sm sm:px-4 lg:hidden">
            <SaharaBrandMark locale={locale} size="sm" onClick={() => navigateToTab('home')} />
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
              <button
                type="button"
                onClick={() => navigateToTab('help')}
                aria-current={activeTab === 'help' ? 'page' : undefined}
                aria-label={t.gradNav.help}
                className={`inline-flex h-10 sm:min-h-11 items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeTab === 'help'
                    ? 'border-[#0D2942] bg-[#E6F7F5] text-[#0D2942]'
                    : 'border-[#DFE5EB] bg-white text-[#607080]'
                }`}
              >
                <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.gradNav.helpShort}</span>
              </button>
              <button
                type="button"
                onClick={() => requestGuardedAction(onLogout)}
                aria-label={t.common.signOut}
                className="inline-flex h-10 sm:min-h-11 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#102536] cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.common.signOutShort}</span>
              </button>
            </div>
          </header>

          <main
            className={`mx-auto w-full ${
              activeTab === 'resume' ? 'max-w-7xl' : 'max-w-5xl'
            } flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 print:max-w-none print:p-0`}
          >
            {loadError && <ErrorAlert message={loadError} locale={locale} onRetry={loadData} />}

            {loading ? (
              <LoadingPanel label={g.loadingLabel} locale={locale} />
            ) : (
              <div key={activeTab} className="sahara-page-enter">
                <Notice desk={desk}/>
                {activeTab==='recruitment'&&<Recruitment desk={desk} initial={linkedJob.current}/>}
                {/* TAB 1: GRADUATE DASHBOARD */}
                {activeTab === 'home' && profile && (
                  <div className="space-y-6 sm:space-y-8">
                    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                      <div className="flex items-start gap-3.5">
                        <SaharaLogoEmblem size="lg" className="hidden sm:block mt-0.5" alt="" />
                        <div>
                          <p className="text-sm font-semibold text-[#008278]">{g.dashboardKicker}</p>
                          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.75rem]">
                            {interpolate(g.welcomeHeading, { name: firstName })}
                          </h1>
                        </div>
                      </div>
                      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-3">
                        <button
                          type="button"
                          onClick={() => navigateToTab('profile')}
                          className="sahara-btn-interactive inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[10px] bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-[#006B63] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {g.completeProfileBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateToTab('status')}
                          className="sahara-btn-interactive inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[10px] border border-[#008278]/40 bg-white px-5 py-2.5 text-sm font-semibold text-[#0D2942] hover:bg-[#E6F7F5] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {g.updateStatusBtn}
                        </button>
                      </div>
                    </div>

                    <Summary desk={desk} open={()=>navigateToTab('recruitment')}/>
                    {/* Dismissible First-Time Orientation Strip */}
                    {showWelcomeGuide && (
                      <section className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5]/80 p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#008278]">{g.guideTitle}</p>
                          <button
                            type="button"
                            onClick={() => setShowWelcomeGuide(false)}
                            aria-label={g.guideHideAria}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-white/70 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
                          <div className="rounded-xl bg-white/90 p-3.5 border border-[#BEECE8]">
                            <p className="text-xs font-bold text-[#0D2942]">{g.guideStep1Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {g.guideStep1Body}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white/90 p-3.5 border border-[#BEECE8]">
                            <p className="text-xs font-bold text-[#0D2942]">{g.guideStep2Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {g.guideStep2Body}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white/90 p-3.5 border border-[#BEECE8]">
                            <p className="text-xs font-bold text-[#0D2942]">{g.guideStep3Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {g.guideStep3Body}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3.5 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={onOpenTour}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#008278] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                          >
                            <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{g.takeTourBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowWelcomeGuide(false)}
                            className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[#607080] hover:text-[#102536] cursor-pointer"
                          >
                            {g.hideGuideBtn}
                          </button>
                        </div>
                      </section>
                    )}

                    {/* Key Metrics Strip */}
                    <div
                      data-tour="grad-dashboard-overview"
                      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
                    >
                      <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs">
                        <p className="text-xs font-medium text-[#607080]">{g.kpiCompletion}</p>
                        <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#0D2942] tabular-nums">
                          {profile.completion_score}%
                        </p>
                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F5F7FA]">
                          <div
                            className="h-full rounded-full bg-[#00A99D] transition-all"
                            style={{ width: `${profile.completion_score}%` }}
                          />
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs">
                        <p className="text-xs font-medium text-[#607080]">{g.kpiEmployment}</p>
                        <div className="mt-2">
                          <EmploymentStatusLabel
                            status={profile.employment_status}
                            locale={locale}
                          />
                        </div>
                        <p className="mt-2 text-xs text-[#607080]">
                          {interpolate(g.kpiUpdatedPrefix, {
                            date: formatLocalizedDate(
                              profile.employment_status_updated_at,
                              locale
                            ),
                          })}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs">
                        <p className="text-xs font-medium text-[#607080]">{g.kpiActiveReferrals}</p>
                        <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#0D2942] tabular-nums">
                          {pendingReferrals.length}
                        </p>
                        <button
                          type="button"
                          onClick={() => navigateToTab('referrals')}
                          className="mt-1 inline-flex min-h-10 items-center text-xs font-semibold text-[#008278] hover:text-[#0D2942] hover:underline cursor-pointer"
                        >
                          {g.kpiViewReferrals}
                        </button>
                      </div>

                      <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs">
                        <p className="text-xs font-medium text-[#607080]">{g.kpiLatestUpdate}</p>
                        <p className="mt-2 text-sm sm:text-base font-bold text-[#0D2942]">
                          {formatLocalizedDate(profile.updated_at, locale)}
                        </p>
                        <p className="mt-2 text-xs text-[#607080]">{g.kpiResumeReady}</p>
                      </div>
                    </div>

                    {/* Getting Started Checklist + Recommended Next Action */}
                    <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 lg:col-span-7">
                        <h2 className="text-lg font-bold text-[#102536]">{g.checklistTitle}</h2>
                        <p className="mt-1 text-sm text-[#607080]">{g.checklistSubtitle}</p>

                        <ul className="mt-4 divide-y divide-slate-100">
                          {checklist.map((item) => (
                            <li key={item.id} className="py-1.5 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={() => navigateFromChecklist(item.targetSection)}
                                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#F5F7FA] cursor-pointer"
                              >
                                <span className="flex min-w-0 items-center gap-3">
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                                      item.completed
                                        ? 'bg-[#E6F7F5] text-[#16835D]'
                                        : 'border border-[#CBD5E1] text-[#607080]'
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {item.completed ? <Check className="h-3.5 w-3.5" /> : null}
                                  </span>
                                  <span
                                    className={`text-sm font-medium leading-snug ${
                                      item.completed
                                        ? 'text-[#607080] line-through'
                                        : 'text-[#102536]'
                                    }`}
                                  >
                                    {locale === 'bm' ? item.labelBm : item.labelEn}
                                  </span>
                                </span>
                                <span className="shrink-0 text-xs font-semibold text-[#0D2942]">
                                  {item.completed ? g.checklistReview : g.checklistUpdate}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section className="flex flex-col justify-between rounded-2xl border border-[#BEECE8] bg-[#E6F7F5] p-5 sm:p-6 lg:col-span-5">
                        <div>
                          <p className="text-xs font-semibold text-[#008278]">
                            {g.nextActionKicker}
                          </p>
                          <h2 className="mt-1.5 text-xl font-bold text-[#102536]">
                            {nextIncomplete ? nextIncompleteLabel : g.nextActionDoneTitle}
                          </h2>
                          <p className="mt-2 text-sm leading-relaxed text-[#607080]">
                            {nextIncomplete ? g.nextActionTodoBody : g.nextActionDoneBody}
                          </p>
                        </div>

                        <div className="mt-5">
                          {nextIncomplete ? (
                            <button
                              type="button"
                              onClick={() => navigateFromChecklist(nextIncomplete.targetSection)}
                              className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                            >
                              {interpolate(g.nextActionGoTo, { label: nextIncompleteLabel })}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigateToTab('resume')}
                              className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                            >
                              {g.previewResumeBtn}
                            </button>
                          )}
                        </div>
                      </section>
                    </div>
                  </div>
                )}

                {/* TAB 2: MY PROFILE (Step 5C.2 / 5C.3 Comprehensive 9-Section Editor) */}
                {activeTab === 'profile' && profile && (
                  <GraduateProfileEditor
                    profile={profile}
                    accountEmail={user.email}
                    activeSection={profileSection}
                    onSectionChange={setProfileSection}
                    onProfileUpdated={handleProfileUpdatedFromEditor}
                    onOpenResume={() => navigateToTab('resume')}
                    onDirtyChange={handleProfileDirtyChange}
                    onUnfinishedEntryChange={handleProfileUnfinishedEntryChange}
                    onSectionDialogChange={setEditorSectionDialogOpen}
                    editorHandleRef={editorHandleRef}
                    locale={locale}
                    sessionResetKey={`${user.id}:${isDemoSession ? 'demo' : 'live'}:${demoVersion}`}
                  />
                )}

                {/* TAB 3: EMPLOYMENT STATUS */}
                {activeTab === 'status' && profile && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{g.statusKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536] sm:text-3xl">
                        {g.statusTitle}
                      </h1>
                      <p className="mt-2 text-base text-[#607080]">{g.statusSubtitle}</p>
                      <p className="mt-2 text-sm font-medium text-[#0D2942]">
                        {g.lastConfirmedUpdate}{' '}
                        <span className="font-mono tabular-nums">
                          {formatLocalizedDate(profile.employment_status_updated_at, locale)}
                        </span>
                      </p>
                    </div>

                    {statusError && (
                      <ErrorAlert
                        message={statusError}
                        locale={locale}
                        onDismiss={() => setStatusError('')}
                      />
                    )}
                    {statusSuccess && (
                      <SuccessBanner
                        message={statusSuccess}
                        locale={locale}
                        onDismiss={() => setStatusSuccess('')}
                      />
                    )}

                    <div data-tour="grad-employment-status">
                      <div
                        id="grad-status-radiogroup"
                        role="radiogroup"
                        aria-label={g.statusRadioAria}
                        aria-invalid={statusSelectionError || undefined}
                        aria-describedby={statusSelectionError ? 'grad-status-error' : undefined}
                        className={`grid gap-3.5 ${
                          statusSelectionError
                            ? 'rounded-2xl border border-[#C24141] p-2'
                            : ''
                        }`}
                      >
                        {EMPLOYMENT_STATUS_OPTIONS.map((opt) => {
                          const active = selectedStatus === opt.value;
                          const copy = getEmploymentStatusOptionCopy(opt.value, locale);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                selectedStatusRef.current = opt.value;
                                setSelectedStatus(opt.value);
                                setStatusSelectionError(false);
                                setStatusSuccess('');
                                setStatusError('');
                              }}
                              className={`flex items-start gap-3.5 rounded-2xl border p-4 sm:p-5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#0D2942] bg-[#E6F7F5]'
                                  : 'border-[#DFE5EB] bg-white hover:border-[#00A99D]'
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                                  active
                                    ? 'border-[#0D2942] bg-[#008278] text-white'
                                    : 'border-[#CBD5E1] bg-white'
                                }`}
                                aria-hidden="true"
                              >
                                {active && <Check className="h-3.5 w-3.5" />}
                              </span>
                              <div>
                                <span className="block text-base font-bold text-[#102536]">
                                  {copy.title}
                                </span>
                                <span className="mt-1 block text-sm leading-relaxed text-[#607080]">
                                  {copy.desc}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <InlineFieldError
                        id="grad-status-error"
                        message={statusSelectionError ? g.statusPickErr : undefined}
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        disabled={statusSaving}
                        onClick={handleSaveEmploymentStatus}
                        className="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-7 py-3 text-base font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                      >
                        {statusSaving && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{statusSaving ? g.updatingStatus : g.updateStatusSubmit}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 4: MY REFERRALS */}
                {activeTab === 'referrals' && (
                  <div data-tour="grad-referrals-section" className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{g.referralsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{g.referralsTitle}</h1>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#607080]">
                        {g.referralsSubtitle}
                      </p>
                    </div>

                    <section
                      aria-labelledby="referrals-privacy-heading"
                      className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5]/70 p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <ShieldCheck
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <h2
                            id="referrals-privacy-heading"
                            className="text-sm font-bold text-[#0D2942]"
                          >
                            {g.referralsConsentTitle}
                          </h2>
                          <ul className="list-disc pl-4 space-y-1 text-xs leading-relaxed text-[#486174]">
                            <li>{g.referralsConsentPreviewExplain}</li>
                            <li>{g.referralsConsentResumeExplain}</li>
                          </ul>
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={openPrivacySettingsFromReferrals}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#008278]/40 bg-white px-4 py-2 text-xs font-semibold text-[#0D2942] hover:bg-[#E6F7F5] cursor-pointer"
                            >
                              <ShieldCheck className="h-4 w-4 shrink-0 text-[#008278]" aria-hidden="true" />
                              <span>{g.referralsConsentBtn}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>

                    {referrals.length === 0 ? (
                      <EmptyState
                        title={g.referralsEmptyTitle}
                        description={g.referralsEmptyDesc}
                        actionLabel={g.completeProfileBtn}
                        onAction={() => navigateToTab('profile')}
                      />
                    ) : (
                      <div className="space-y-5">
                        {referrals.map((ref) => (
                          <article
                            key={ref.id}
                            className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <h2 className="text-lg font-bold text-[#102536]">
                                  {ref.recommended_position}
                                </h2>
                                <p className="mt-1 text-sm font-semibold text-[#008278]">
                                  {ref.company_name}
                                  {ref.company_location ? ` · ${ref.company_location}` : ''}
                                </p>
                                <div className="mt-2">
                                  <VerificationStatusLabel
                                    status={ref.company_verification_status || 'verified'}
                                    loiReference={ref.company_loi_reference}
                                    locale={locale}
                                  />
                                </div>
                              </div>
                              <div className="text-left sm:text-right text-xs text-[#607080] shrink-0">
                                <p>
                                  {interpolate(g.referredOn, {
                                    date: formatLocalizedDate(ref.referred_at, locale),
                                  })}
                                </p>
                                <p className="mt-1">
                                  {interpolate(g.referredBy, { name: ref.referred_by })}
                                </p>
                              </div>
                            </div>

                            <ReferralTimeline status={ref.status} locale={locale} />
                            <ReferralPanel desk={desk} r={ref}/>

                            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                              <div className="text-sm">
                                <p className="font-semibold text-[#102536]">
                                  {g.careerCentreNotes}
                                </p>
                                <p className="mt-1 text-[#607080]">
                                  {ref.cedec_notes || g.noNotesRecorded}
                                </p>
                              </div>
                              <div className="text-sm">
                                <p className="font-semibold text-[#102536]">{g.nextActionLabel}</p>
                                <p className="mt-1 text-[#607080]">
                                  {ref.employer_notes ||
                                    (ref.status === 'Referred'
                                      ? g.adviceReferred
                                      : ref.status === 'Interview Scheduled'
                                      ? g.adviceInterview
                                      : g.adviceGeneral)}
                                </p>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: MY RÉSUMÉ (Step 5D/5E Eight Templates & Persistent Customisation) */}
                {activeTab === 'resume' && profile && (
                  <ResumeBuilder
                    profile={profile}
                    locale={locale}
                    onEditProfile={() => navigateToTab('profile')}
                    profileSaveVersion={profileSaveVersion}
                    sessionResetKey={`${user.id}:${isDemoSession ? 'demo' : 'live'}:${demoVersion}`}
                    onDirtyChange={handleResumeDirtyChange}
                    onModalOpenChange={setResumeModalOpen}
                    builderHandleRef={resumeHandleRef}
                  />
                )}

                {/* TAB 6: HELP & SETTINGS */}
                {activeTab === 'help' && profile && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{g.helpKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{g.helpTitle}</h1>
                    </div>

                    {sharingError && (
                      <ErrorAlert
                        message={sharingError}
                        locale={locale}
                        onDismiss={() => setSharingError('')}
                      />
                    )}

                    {sharingMessage && (
                      <SuccessBanner
                        message={sharingMessage}
                        locale={locale}
                        onDismiss={() => setSharingMessage('')}
                      />
                    )}

                    {returnToReferralsAfterPrivacy && (
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setReturnToReferralsAfterPrivacy(false);
                            setActiveTab('referrals');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#DFE5EB] bg-white px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{g.backToReferralsBtn}</span>
                        </button>
                      </div>
                    )}

                    <section
                      id="grad-privacy-preferences"
                      ref={privacySectionRef}
                      tabIndex={-1}
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4 focus:outline-none focus:ring-2 focus:ring-[#008278]"
                    >
                      <div className="flex items-start gap-3">
                        <ShieldCheck
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="text-base font-bold text-[#102536]">
                            {g.sharingCardTitle}
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                            {g.sharingCardBody}
                          </p>
                          <p className="mt-2 rounded-lg bg-[#F5F7FA] px-3 py-2 text-xs leading-relaxed text-[#486174]">
                            {g.sharingResumeDistinction}
                          </p>
                          <label className="mt-4 flex items-start gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={sharingSaving}
                              checked={profile.employer_preview_consent}
                              onChange={(e) => handleToggleEmployerPreview(e.target.checked)}
                              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] text-[#0D2942]"
                            />
                            <span className="text-sm font-semibold leading-snug text-[#102536]">
                              {g.sharingCheckboxLabel}
                            </span>
                          </label>
                        </div>
                      </div>
                    </section>

                    <section
                      data-tour="grad-help-replay"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4"
                    >
                      <h2 className="text-base font-bold text-[#102536]">{g.guidedHelpTitle}</h2>
                      <p className="text-xs text-[#607080]">{t.cedecPortal.helpLanguageNote}</p>
                      <div className="border-t border-slate-100 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-[#607080]">{g.guidedHelpBody}</p>
                        <button
                          type="button"
                          onClick={onOpenTour}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[#008278]/40 bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#BEECE8] cursor-pointer"
                        >
                          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{g.replayTourBtn}</span>
                        </button>
                      </div>
                    </section>

                    <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-3">
                      <h2 className="text-base font-bold text-[#102536]">{g.glossaryTitle}</h2>
                      <TermHint term={g.glossaryLoiTerm} explanation={g.glossaryLoiExplain} />
                      <TermHint term={g.glossaryFypTerm} explanation={g.glossaryFypExplain} />
                    </section>
                  </div>
                )}
              </div>
            )}
          </main>
          <PortalSocialFooter
            locale={locale}
            placement="graduate_portal"
            maxWidthClass={activeTab === 'resume' ? 'max-w-7xl' : 'max-w-5xl'}
          />
        </div>
      </div>

      {/* Accessible 5-Tab Mobile Bottom Navigation Bar */}
      <nav
        aria-label={g.mobileNavAria}
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-[#DFE5EB] bg-white/95 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid" style={{gridTemplateColumns: "repeat("+mobileBottomTabs.length+",minmax(0,1fr))"}}>
          {mobileBottomTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[#0D2942]' : 'text-[#607080]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[#008278]"
                  />
                )}
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.id === 'referrals' && pendingReferrals.length > 0 && (
                    <span
                      aria-label={interpolate(g.activeCountAria, {
                        count: pendingReferrals.length,
                      })}
                      className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#008278] px-1 font-mono text-[10px] font-bold text-white tabular-nums"
                    >
                      {pendingReferrals.length}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full leading-none">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Accessible 3-Choice Unsaved Changes Navigation Guard Dialog (UX-5C-002 / UX-5C-004 / Step 5E) */}
      {pendingNavGuard && (() => {
        const isResumeOnlyGuard =
          activeTab === 'resume' &&
          resumeDirty &&
          !profileDirty &&
          !profileHasUnfinishedEntry &&
          !statusDirty;
        const rb = t.resumeBuilder;
        const isRetrySwitchMode = Boolean(navGuardBlock?.savedAlready) && !hasUnsavedGradChanges;
        const isBlocked = Boolean(navGuardBlock) || (activeTab === 'profile' && profileHasUnfinishedEntry);
        const primaryDisabled =
          navGuardSaving ||
          demoBusy ||
          (!isRetrySwitchMode && activeTab === 'profile' && profileHasUnfinishedEntry) ||
          (!isRetrySwitchMode &&
            activeTab === 'resume' &&
            Boolean(resumeHandleRef.current && !resumeHandleRef.current.canSavePreferences()));
        const primaryLabel =
          navGuardPhase === 'switching'
            ? pe.navGuardSwitchingBtn
            : navGuardPhase === 'saving'
            ? pe.navGuardSavingBtn
            : isRetrySwitchMode
            ? pe.navGuardRetrySwitchBtn
            : isResumeOnlyGuard
            ? rb.navGuardResumeSaveContinueBtn
            : pe.navGuardSaveContinueBtn;
        const stayLabel =
          isBlocked && !isRetrySwitchMode
            ? pe.navGuardReturnToEditingBtn
            : isResumeOnlyGuard
            ? rb.navGuardResumeStayBtn
            : pe.navGuardStayBtn;

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0D2942]/50 p-4 backdrop-blur-xs"
            role="presentation"
            onClick={dismissNavGuardDialog}
          >
            <div
              ref={navGuardDialogRef}
              tabIndex={-1}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="nav-guard-dialog-title"
              aria-describedby="nav-guard-dialog-desc"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-xl space-y-4 outline-none"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 id="nav-guard-dialog-title" className="text-base font-bold text-[#0D2942]">
                    {isResumeOnlyGuard ? rb.navGuardResumeTitle : pe.navGuardTitle}
                  </h2>
                  <p
                    id="nav-guard-dialog-desc"
                    className="mt-1.5 text-sm leading-relaxed text-[#475569]"
                  >
                    {isResumeOnlyGuard ? rb.navGuardResumeBody : pe.navGuardBody}
                  </p>
                  {activeTab === 'profile' && profileHasUnfinishedEntry && !navGuardBlock && (
                    <p
                      role="alert"
                      className="mt-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#92400E]"
                    >
                      {pe.navGuardFinishEntryFirst}
                    </p>
                  )}
                  {navGuardBlock && (
                    <p
                      role="alert"
                      className={`mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                        navGuardBlock.kind === 'unfinished_entry' ||
                        navGuardBlock.kind === 'newer_edits'
                          ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                          : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                      }`}
                    >
                      {navGuardBlock.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  ref={navGuardStayBtnRef}
                  type="button"
                  disabled={navGuardSaving}
                  onClick={dismissNavGuardDialog}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#F5F7FA] disabled:opacity-60 cursor-pointer"
                >
                  {stayLabel}
                </button>
                <button
                  type="button"
                  disabled={primaryDisabled}
                  onClick={() => void handleNavGuardSaveAndContinue()}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#008278] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-50 cursor-pointer"
                >
                  {navGuardSaving && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{primaryLabel}</span>
                </button>
                {!isRetrySwitchMode && (
                  <button
                    type="button"
                    disabled={navGuardSaving || demoBusy}
                    onClick={() => void handleNavGuardDiscardAndContinue()}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#FCA5A5] bg-white px-4 py-2 text-sm font-semibold text-[#C24141] hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    {isResumeOnlyGuard
                      ? rb.navGuardResumeDiscardContinueBtn
                      : pe.navGuardDiscardContinueBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
