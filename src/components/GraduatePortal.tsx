import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  Compass,
  FileText,
  HelpCircle,
  Home,
  Inbox,
  Loader2,
  LogOut,
  Printer,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/apiClient';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  getAvailabilityLabel,
  getDisciplineLabel,
  getEmploymentStatusOptionCopy,
  getLocationLabel,
  getQualificationLabel,
  getTranscriptStatusLabel,
  interpolate,
  localizeErrorMessage,
  type Locale,
} from '../shared/i18n';
import {
  DISCIPLINE_SKILL_SUGGESTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  LANGUAGE_OPTIONS,
  PRACTICAL_SKILL_SUGGESTIONS,
  SABAH_LOCATIONS,
  SOFT_SKILL_SUGGESTIONS,
  getFirstName,
  getProfileChecklist,
  validatePortfolioUrl,
} from '../shared/logic';
import type {
  EmploymentStatus,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  QualificationLevel,
  Referral,
  TranscriptStatus,
  UserRole,
} from '../shared/types';
import {
  DemoModeBanner,
  EmptyState,
  EmploymentStatusLabel,
  ErrorAlert,
  LanguageToggle,
  LoadingPanel,
  ReferralTimeline,
  SaharaBrandMark,
  SaharaLogoEmblem,
  SkillTagInput,
  StorageStatusNote,
  SuccessBanner,
  TermHint,
  VerificationStatusLabel,
} from './SharedUI';

type GradTab = 'home' | 'profile' | 'status' | 'referrals' | 'resume' | 'help';

interface GraduatePortalProps {
  user: PublicUser;
  initialProfile: GraduateProfile | null;
  health: HealthResponse;
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  onOpenTour: () => void;
  onLogout: () => void;
  onSwitchDemoRole?: (role: UserRole) => void;
  onResetDemo?: () => void;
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
  onLogout,
  onSwitchDemoRole,
  onResetDemo,
  demoBusy = false,
  demoNotice = '',
  onDismissDemoNotice,
}: GraduatePortalProps) {
  const isDemoSession = Boolean(user.is_demo);
  const t = TRANSLATIONS[locale];
  const g = t.gradPortal;
  const w = t.wizard;

  const [activeTab, setActiveTab] = useState<GradTab>('home');
  const [profile, setProfile] = useState<GraduateProfile | null>(initialProfile);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Editable profile state
  const [draft, setDraft] = useState<GraduateProfile | null>(initialProfile);
  const [disciplinePreset, setDisciplinePreset] = useState('Software Engineering');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileSection, setProfileSection] = useState<
    'education' | 'skills' | 'experience' | 'preferences'
  >('education');
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(true);

  // Employment status state
  const [selectedStatus, setSelectedStatus] = useState<EmploymentStatus>(
    initialProfile?.employment_status || ''
  );
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState('');
  const [statusError, setStatusError] = useState('');

  // Settings saving
  const [sharingSaving, setSharingSaving] = useState(false);
  const [sharingMessage, setSharingMessage] = useState('');
  const [sharingError, setSharingError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [grads, refs] = await Promise.all([api.listGraduates(), api.listReferrals()]);
      const own = grads[0] || initialProfile;
      setProfile(own);
      setDraft(own);
      setSelectedStatus(own?.employment_status || '');
      setReferrals(refs);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.loadError
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
      setActiveTab('status');
    } else if (target === 'settings') {
      setActiveTab('help');
    } else {
      if (target === 'education' || target === 'skills' || target === 'experience') {
        setProfileSection(target);
      } else {
        setProfileSection('preferences');
      }
      setActiveTab('profile');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const updateDraft = <K extends keyof GraduateProfile>(key: K, value: GraduateProfile[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    setProfileDirty(true);
    setProfileError('');
    setProfileMessage('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setProfileError('');
    setProfileMessage('');

    if (draft.portfolio_url?.trim()) {
      const check = validatePortfolioUrl(draft.portfolio_url);
      if (!check.valid) {
        setProfileError(localizeErrorMessage(check.error || w.errPortfolio, locale));
        return;
      }
    }

    setProfileSaving(true);
    try {
      const saved = await api.updateGraduate(draft.id, draft);
      setProfile(saved);
      setDraft(saved);
      setSelectedStatus(saved.employment_status);
      setProfileDirty(false);
      setProfileMessage(g.profileSavedMsg);
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.profileSaveErr
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveEmploymentStatus = async () => {
    if (!profile) return;
    setStatusError('');
    setStatusSuccess('');
    if (!selectedStatus) {
      setStatusError(g.statusPickErr);
      return;
    }

    setStatusSaving(true);
    try {
      const saved = await api.patchGraduate(profile.id, {
        employment_status: selectedStatus,
      });
      setProfile(saved);
      setDraft(saved);
      setStatusSuccess(g.statusSavedMsg);
    } catch (err) {
      setStatusError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.statusSaveErr
      );
    } finally {
      setStatusSaving(false);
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
      setDraft(saved);
      setSharingMessage(nextVal ? g.sharingEnabledMsg : g.sharingDisabledMsg);
    } catch (err) {
      setSharingError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : g.sharingErrMsg
      );
    } finally {
      setSharingSaving(false);
    }
  };

  const navItems: Array<{
    id: GradTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t.gradNav.home, mobileLabel: t.gradNav.homeShort, icon: Home },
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

  const mobileBottomTabs = navItems.filter((item) => item.id !== 'help');

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#102536] pb-24 lg:pb-0">
      {isDemoSession && (
        <DemoModeBanner
          locale={locale}
          currentRole={user.role}
          onSwitchDemoRole={onSwitchDemoRole}
          onResetDemo={onResetDemo}
          onExitDemo={onLogout}
          demoBusy={demoBusy}
          demoNotice={demoNotice}
          onDismissDemoNotice={onDismissDemoNotice}
        />
      )}

      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-[#DFE5EB] bg-white p-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
          <div className="space-y-6">
            <SaharaBrandMark locale={locale} showSubtitle onClick={() => setActiveTab('home')} />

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
                    onClick={() => setActiveTab(item.id)}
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
              onClick={onLogout}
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
            <SaharaBrandMark locale={locale} size="sm" onClick={() => setActiveTab('home')} />
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
              <button
                type="button"
                onClick={() => {
                  setActiveTab('help');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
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
                onClick={onLogout}
                aria-label={t.common.signOut}
                className="inline-flex h-10 sm:min-h-11 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#102536] cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.common.signOutShort}</span>
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
            {loadError && <ErrorAlert message={loadError} locale={locale} onRetry={loadData} />}

            {loading ? (
              <LoadingPanel label={g.loadingLabel} locale={locale} />
            ) : (
              <div key={activeTab} className="sahara-page-enter">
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
                          onClick={() => setActiveTab('profile')}
                          className="sahara-btn-interactive inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[10px] bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-[#006B63] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {g.completeProfileBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('status')}
                          className="sahara-btn-interactive inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-[10px] border border-[#008278]/40 bg-white px-5 py-2.5 text-sm font-semibold text-[#0D2942] hover:bg-[#E6F7F5] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {g.updateStatusBtn}
                        </button>
                      </div>
                    </div>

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
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
                          onClick={() => setActiveTab('referrals')}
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
                              onClick={() => setActiveTab('resume')}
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

                {/* TAB 2: MY PROFILE */}
                {activeTab === 'profile' && draft && (
                  <form onSubmit={handleSaveProfile} className="space-y-5 sm:space-y-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#008278]">{g.profileKicker}</p>
                        <h1 className="mt-1 text-2xl font-bold text-[#102536]">{g.profileTitle}</h1>
                        <p className="mt-1 text-sm text-[#607080]">{g.profileSubtitle}</p>
                      </div>
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                      >
                        {profileSaving && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{profileSaving ? g.saving : g.saveProfileBtn}</span>
                      </button>
                    </div>

                    {/* Focused 4-Tab Section Switcher */}
                    <div
                      role="tablist"
                      aria-label={g.profileSectionsAria}
                      className="grid grid-cols-2 gap-2 rounded-2xl border border-[#DFE5EB] bg-white p-2 sm:grid-cols-4"
                    >
                      {(
                        [
                          { id: 'education', label: g.sec1Tab },
                          { id: 'skills', label: g.sec2Tab },
                          { id: 'experience', label: g.sec3Tab },
                          { id: 'preferences', label: g.sec4Tab },
                        ] as const
                      ).map((sec) => {
                        const active = profileSection === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setProfileSection(sec.id)}
                            className={`min-h-11 rounded-xl px-2.5 py-2 text-xs font-semibold leading-snug transition-colors sm:px-3 sm:text-sm cursor-pointer ${
                              active
                                ? 'bg-[#008278] text-white'
                                : 'text-[#607080] hover:bg-[#E6F7F5] hover:text-[#0D2942]'
                            }`}
                          >
                            {sec.label}
                          </button>
                        );
                      })}
                    </div>

                    {profileDirty && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
                        {g.unsavedBannerPrefix} <strong>{g.saveProfileBtn}</strong>.
                      </div>
                    )}
                    {profileError && (
                      <ErrorAlert
                        message={profileError}
                        locale={locale}
                        onDismiss={() => setProfileError('')}
                      />
                    )}
                    {profileMessage && (
                      <SuccessBanner
                        message={profileMessage}
                        locale={locale}
                        onDismiss={() => setProfileMessage('')}
                      />
                    )}

                    {/* Basic & Education */}
                    {profileSection === 'education' && (
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                        <h2 className="text-lg font-bold text-[#102536]">{g.sec1Heading}</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="prof-name" className="block text-sm font-semibold">
                              {w.fullNameLabel}
                            </label>
                            <input
                              id="prof-name"
                              type="text"
                              value={draft.full_name}
                              onChange={(e) => updateDraft('full_name', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-phone" className="block text-sm font-semibold">
                              {g.phoneOptional}
                            </label>
                            <input
                              id="prof-phone"
                              type="tel"
                              value={draft.phone}
                              onChange={(e) => updateDraft('phone', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-inst" className="block text-sm font-semibold">
                              {w.institutionLabel}
                            </label>
                            <input
                              id="prof-inst"
                              type="text"
                              value={draft.institution}
                              onChange={(e) => updateDraft('institution', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-fac" className="block text-sm font-semibold">
                              {g.facultySlash}
                            </label>
                            <input
                              id="prof-fac"
                              type="text"
                              value={draft.faculty}
                              onChange={(e) => updateDraft('faculty', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-qual" className="block text-sm font-semibold">
                              {w.qualificationLabel}
                            </label>
                            <select
                              id="prof-qual"
                              value={draft.qualification_level}
                              onChange={(e) =>
                                updateDraft(
                                  'qualification_level',
                                  e.target.value as QualificationLevel
                                )
                              }
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                            >
                              <option value="">{w.selectQualification}</option>
                              {(
                                [
                                  'Bachelor Degree',
                                  'TVET Diploma',
                                  'SKM Certificate',
                                  'Postgraduate (Master / PhD)',
                                ] as const
                              ).map((val) => (
                                <option key={val} value={val}>
                                  {getQualificationLabel(val, locale)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="prof-prog" className="block text-sm font-semibold">
                              {g.programmeSlash}
                            </label>
                            <input
                              id="prof-prog"
                              type="text"
                              value={draft.programme}
                              onChange={(e) => updateDraft('programme', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-year" className="block text-sm font-semibold">
                              {w.gradYearLabel}
                            </label>
                            <select
                              id="prof-year"
                              value={draft.graduation_year ? String(draft.graduation_year) : ''}
                              onChange={(e) =>
                                updateDraft(
                                  'graduation_year',
                                  e.target.value ? Number(e.target.value) : null
                                )
                              }
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                            >
                              <option value="">{w.selectYear}</option>
                              {[2027, 2026, 2025, 2024, 2023, 2022].map((y) => (
                                <option key={y} value={String(y)}>
                                  {y}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="prof-trans" className="block text-sm font-semibold">
                              {w.transcriptLabel}
                            </label>
                            <select
                              id="prof-trans"
                              value={draft.transcript_status}
                              onChange={(e) =>
                                updateDraft('transcript_status', e.target.value as TranscriptStatus)
                              }
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                            >
                              <option value="">{w.selectTranscript}</option>
                              {(
                                [
                                  'Official Transcript Available',
                                  'Temporary / Provisional Transcript',
                                  'Final-Year Student (In Progress)',
                                ] as const
                              ).map((val) => (
                                <option key={val} value={val}>
                                  {getTranscriptStatusLabel(val, locale)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="prof-summary" className="block text-sm font-semibold">
                            {g.careerSummaryLabel}
                          </label>
                          <textarea
                            id="prof-summary"
                            rows={3}
                            value={draft.career_summary}
                            onChange={(e) => updateDraft('career_summary', e.target.value)}
                            placeholder={g.careerSummaryPlaceholder}
                            className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                          />
                        </div>
                      </section>
                    )}

                    {/* Skills */}
                    {profileSection === 'skills' && (
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h2 className="text-lg font-bold text-[#102536]">{g.sec2Heading}</h2>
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
                          tags={draft.technical_skills}
                          onChange={(tags) => updateDraft('technical_skills', tags)}
                          suggestions={DISCIPLINE_SKILL_SUGGESTIONS[disciplinePreset] || []}
                          locale={locale}
                        />
                        <SkillTagInput
                          id="prof-prac-skills"
                          label={w.practicalSkillsLabel}
                          tags={draft.practical_skills}
                          onChange={(tags) => updateDraft('practical_skills', tags)}
                          suggestions={PRACTICAL_SKILL_SUGGESTIONS}
                          locale={locale}
                        />
                        <SkillTagInput
                          id="prof-soft-skills"
                          label={g.softSkillsLabel}
                          tags={draft.soft_skills}
                          onChange={(tags) => updateDraft('soft_skills', tags)}
                          suggestions={SOFT_SKILL_SUGGESTIONS}
                          locale={locale}
                        />
                        <SkillTagInput
                          id="prof-certs"
                          label={g.certificationsLabel}
                          tags={draft.certifications}
                          onChange={(tags) => updateDraft('certifications', tags)}
                          placeholder={g.certificationsPlaceholder}
                          locale={locale}
                        />
                      </section>
                    )}

                    {/* Projects & Internship */}
                    {profileSection === 'experience' && (
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                        <h2 className="text-lg font-bold text-[#102536]">{g.sec3Heading}</h2>

                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-semibold">{g.fypCapstoneTitle}</h3>
                            <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.fyp_not_applicable}
                                onChange={(e) =>
                                  updateDraft('fyp_not_applicable', e.target.checked)
                                }
                                className="h-5 w-5 rounded border-[#CBD5E1]"
                              />
                              <span>{g.notApplicable}</span>
                            </label>
                          </div>
                          {!draft.fyp_not_applicable && (
                            <div className="space-y-3">
                              <input
                                type="text"
                                aria-label={g.projectTitleAria}
                                value={draft.fyp_title}
                                onChange={(e) => updateDraft('fyp_title', e.target.value)}
                                placeholder={g.projectTitlePlaceholder}
                                className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                              />
                              <textarea
                                rows={3}
                                aria-label={g.projectDescAria}
                                value={draft.fyp_summary}
                                onChange={(e) => updateDraft('fyp_summary', e.target.value)}
                                placeholder={g.projectDescPlaceholder}
                                className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 border-t border-slate-100 pt-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-semibold">{g.internshipOjtTitle}</h3>
                            <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.internship_not_applicable}
                                onChange={(e) =>
                                  updateDraft('internship_not_applicable', e.target.checked)
                                }
                                className="h-5 w-5 rounded border-[#CBD5E1]"
                              />
                              <span>{g.notApplicable}</span>
                            </label>
                          </div>
                          {!draft.internship_not_applicable && (
                            <div className="space-y-3">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <input
                                  type="text"
                                  aria-label={g.internshipCompanyAria}
                                  value={draft.internship_org}
                                  onChange={(e) => updateDraft('internship_org', e.target.value)}
                                  placeholder={g.internshipOrgPlaceholder}
                                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                                />
                                <input
                                  type="text"
                                  aria-label={g.internshipRoleAria}
                                  value={draft.internship_role}
                                  onChange={(e) => updateDraft('internship_role', e.target.value)}
                                  placeholder={g.internshipRolePlaceholder}
                                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                                />
                              </div>
                              <textarea
                                rows={3}
                                aria-label={g.internshipSummaryAria}
                                value={draft.internship_summary}
                                onChange={(e) => updateDraft('internship_summary', e.target.value)}
                                placeholder={g.internshipSummaryPlaceholder}
                                className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                              />
                            </div>
                          )}
                        </div>
                      </section>
                    )}

                    {/* Career Preferences */}
                    {profileSection === 'preferences' && (
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                        <h2 className="text-lg font-bold text-[#102536]">{g.sec4Heading}</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="prof-field" className="block text-sm font-semibold">
                              {g.preferredCareerField}
                            </label>
                            <input
                              id="prof-field"
                              type="text"
                              value={draft.preferred_field}
                              onChange={(e) => updateDraft('preferred_field', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                            />
                          </div>
                          <div>
                            <label htmlFor="prof-loc" className="block text-sm font-semibold">
                              {w.preferredLocationLabel}
                            </label>
                            <select
                              id="prof-loc"
                              value={draft.preferred_location}
                              onChange={(e) => updateDraft('preferred_location', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                            >
                              <option value="">{g.selectPreferredLocation}</option>
                              {SABAH_LOCATIONS.map((l) => (
                                <option key={l} value={l}>
                                  {getLocationLabel(l, locale)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="prof-avail" className="block text-sm font-semibold">
                              {g.availabilityLabel}
                            </label>
                            <select
                              id="prof-avail"
                              value={draft.availability}
                              onChange={(e) => updateDraft('availability', e.target.value)}
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                            >
                              <option value="">{w.selectAvailability}</option>
                              {(
                                [
                                  'Immediate',
                                  '2 Weeks Notice',
                                  '1 Month Notice',
                                  'After Graduation',
                                ] as const
                              ).map((val) => (
                                <option key={val} value={val}>
                                  {getAvailabilityLabel(val, locale)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="prof-sal" className="block text-sm font-semibold">
                              {g.salaryOptionalLabel}
                            </label>
                            <input
                              id="prof-sal"
                              type="number"
                              min={0}
                              step={100}
                              value={draft.expected_salary_rm ?? ''}
                              onChange={(e) =>
                                updateDraft(
                                  'expected_salary_rm',
                                  e.target.value === '' ? null : Number(e.target.value)
                                )
                              }
                              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base tabular-nums"
                            />
                            <p className="mt-1 text-xs text-[#607080]">{g.salaryHint}</p>
                          </div>
                        </div>

                        <div>
                          <span className="block text-sm font-semibold">{w.languagesLabel}</span>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {LANGUAGE_OPTIONS.map((lang) => {
                              const active = draft.languages.includes(lang);
                              return (
                                <button
                                  key={lang}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(
                                      'languages',
                                      active
                                        ? draft.languages.filter((l) => l !== lang)
                                        : [...draft.languages, lang]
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

                        <div>
                          <label htmlFor="prof-url" className="block text-sm font-semibold">
                            {g.portfolioOptionalLabel}
                          </label>
                          <input
                            id="prof-url"
                            type="url"
                            value={draft.portfolio_url}
                            onChange={(e) => updateDraft('portfolio_url', e.target.value)}
                            placeholder="https://linkedin.com/in/your-name"
                            className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-base"
                          />
                        </div>
                      </section>
                    )}

                    {/* Bottom Section Navigation + Save */}
                    <div className="flex flex-col gap-2.5 rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                      >
                        {profileSaving && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{profileSaving ? g.saving : g.saveProfileBtn}</span>
                      </button>

                      {profileSection !== 'preferences' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const order = [
                              'education',
                              'skills',
                              'experience',
                              'preferences',
                            ] as const;
                            const nextIdx = Math.min(
                              order.length - 1,
                              order.indexOf(profileSection) + 1
                            );
                            setProfileSection(order[nextIdx]);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          <span>{g.nextSectionBtn}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab('resume')}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[#008278]/40 bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#BEECE8] cursor-pointer"
                        >
                          <span>{g.previewResumeArrow}</span>
                        </button>
                      )}
                    </div>
                  </form>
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

                    <div
                      role="radiogroup"
                      aria-label={g.statusRadioAria}
                      className="grid gap-3.5"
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
                              setSelectedStatus(opt.value);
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
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{g.referralsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{g.referralsTitle}</h1>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#607080]">
                        {g.referralsSubtitle}
                      </p>
                    </div>

                    {referrals.length === 0 ? (
                      <EmptyState
                        title={g.referralsEmptyTitle}
                        description={g.referralsEmptyDesc}
                        actionLabel={g.completeProfileBtn}
                        onAction={() => setActiveTab('profile')}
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

                {/* TAB 5: MY RÉSUMÉ */}
                {activeTab === 'resume' && profile && (
                  <div className="space-y-6">
                    <div className="no-print flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#008278]">{g.resumeKicker}</p>
                        <h1 className="mt-1 text-2xl font-bold text-[#102536]">{g.resumeTitle}</h1>
                        <p className="mt-1 text-sm text-[#607080]">
                          {g.resumeTipPrefix} <strong>{g.printResumeBtn}</strong>
                          {g.resumeTipMid}
                        </p>
                      </div>
                      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab('profile')}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          {g.editProfileBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                        >
                          <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{g.printResumeBtn}</span>
                        </button>
                      </div>
                    </div>

                    <article className="print-only-sheet rounded-2xl border border-[#DFE5EB] bg-white p-5 sm:p-10 space-y-6 shadow-xs">
                      <header className="flex items-start justify-between gap-4 border-b border-[#DFE5EB] pb-5">
                        <div className="min-w-0">
                          <h2 className="text-xl sm:text-2xl font-bold text-[#102536]">
                            {profile.full_name}
                          </h2>
                          <p className="mt-1 text-base font-medium text-[#008278]">
                            {[
                              profile.qualification_level
                                ? getQualificationLabel(profile.qualification_level, locale)
                                : '',
                              profile.programme,
                            ]
                              .filter(Boolean)
                              .join(` ${w.summaryInConnector} `)}
                          </p>
                          <p className="mt-2 break-words text-sm text-[#607080]">
                            {[
                              profile.email,
                              profile.phone,
                              profile.preferred_location
                                ? getLocationLabel(profile.preferred_location, locale)
                                : '',
                              profile.portfolio_url,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <SaharaLogoEmblem size="md" alt="SaHARA" className="shrink-0" />
                      </header>

                      {profile.career_summary && (
                        <section>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                            {g.resumeSummaryHeading}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-[#102536]">
                            {profile.career_summary}
                          </p>
                        </section>
                      )}

                      <section>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                          {g.resumeEducationHeading}
                        </h3>
                        <div className="mt-2 text-sm text-[#102536]">
                          <p className="font-semibold">
                            {profile.institution || g.resumeInstitutionFallback}
                          </p>
                          <p className="text-[#607080]">
                            {[
                              profile.qualification_level
                                ? getQualificationLabel(profile.qualification_level, locale)
                                : '',
                              profile.programme,
                              profile.faculty,
                              profile.graduation_year
                                ? interpolate(g.resumeCohort, { year: profile.graduation_year })
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {profile.transcript_status && (
                            <p className="mt-1 text-xs text-[#607080]">
                              {g.resumeTranscriptPrefix}{' '}
                              {getTranscriptStatusLabel(profile.transcript_status, locale)}
                            </p>
                          )}
                        </div>
                      </section>

                      {(profile.technical_skills.length > 0 ||
                        profile.practical_skills.length > 0 ||
                        profile.soft_skills.length > 0) && (
                        <section>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                            {g.resumeSkillsHeading}
                          </h3>
                          <div className="mt-2 space-y-1.5 text-sm text-[#102536]">
                            {profile.technical_skills.length > 0 && (
                              <p>
                                <strong>{g.resumeTechnicalLabel}</strong>{' '}
                                {profile.technical_skills.join(', ')}
                              </p>
                            )}
                            {profile.practical_skills.length > 0 && (
                              <p>
                                <strong>{g.resumePracticalLabel}</strong>{' '}
                                {profile.practical_skills.join(', ')}
                              </p>
                            )}
                            {profile.soft_skills.length > 0 && (
                              <p>
                                <strong>{g.resumeSoftLabel}</strong>{' '}
                                {profile.soft_skills.join(', ')}
                              </p>
                            )}
                            {profile.languages.length > 0 && (
                              <p>
                                <strong>{g.resumeLanguagesLabel}</strong>{' '}
                                {profile.languages.join(', ')}
                              </p>
                            )}
                          </div>
                        </section>
                      )}

                      {!profile.fyp_not_applicable && profile.fyp_title && (
                        <section>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                            {g.resumeFypHeading}
                          </h3>
                          <p className="mt-2 text-sm font-semibold text-[#102536]">
                            {profile.fyp_title}
                          </p>
                          {profile.fyp_summary && (
                            <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                              {profile.fyp_summary}
                            </p>
                          )}
                        </section>
                      )}

                      {!profile.internship_not_applicable && profile.internship_org && (
                        <section>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                            {g.resumeInternshipHeading}
                          </h3>
                          <p className="mt-2 text-sm font-semibold text-[#102536]">
                            {profile.internship_role
                              ? `${profile.internship_role} — ${profile.internship_org}`
                              : profile.internship_org}
                          </p>
                          {profile.internship_summary && (
                            <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                              {profile.internship_summary}
                            </p>
                          )}
                        </section>
                      )}

                      {profile.certifications.length > 0 && (
                        <section>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008278]">
                            {g.resumeCertsHeading}
                          </h3>
                          <ul className="mt-2 list-disc pl-5 text-sm text-[#102536] space-y-1">
                            {profile.certifications.map((c) => (
                              <li key={c}>{c}</li>
                            ))}
                          </ul>
                        </section>
                      )}
                    </article>
                  </div>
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

                    <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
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

                    <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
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
        </div>
      </div>

      {/* Accessible 5-Tab Mobile Bottom Navigation Bar */}
      <nav
        aria-label={g.mobileNavAria}
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-[#DFE5EB] bg-white/95 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-5">
          {mobileBottomTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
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
    </div>
  );
}
