import { BriefcaseBusiness } from 'lucide-react';
import { Notice, Select, Summary, useRecruitment } from './recruitment/common';
import { Recruitment } from './recruitment/Recruitment';
import { ReferralPanel } from './recruitment/Review';
import { RequestDetail } from './recruitment/Officer';
import { opportunities } from '../shared/recruitment';
import React, { useCallback, useEffect, useState } from 'react';
import type { PortalTourState, TourNavigationRequest } from './ProductTour';
import {
  Briefcase,
  Building2,
  Compass,
  FlaskConical,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/apiClient';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  getDemandStatusLabel,
  getQualificationLabel,
  getReferralStatusLabel,
  interpolate,
  localizeErrorMessage,
  type Locale,
} from '../shared/i18n';
import {
  ALL_REFERRAL_STATUSES,
  containsSensitiveIdData,
  getFirstName,
  validateEmployerDemandInput,
  type EmployerDemandFieldErrorCode,
  type EmployerDemandFieldKey,
} from '../shared/logic';
import type {
  Company,
  EmployerDemand,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  Referral,
  ReferralStatus,
  UserRole,
} from '../shared/types';
import {
  DemoModeBanner,
  EmptyState,
  ErrorAlert,
  InlineFieldError,
  LanguageToggle,
  LoadingPanel,
  PortalSocialFooter,
  ReferralTimeline,
  SaharaBrandMark,
  SaharaLogoEmblem,
  SkillTagInput,
  StorageStatusNote,
  SuccessBanner,
  VerificationStatusLabel,
  focusFieldById,
} from './SharedUI';

const DEMAND_FIELD_IDS: Record<EmployerDemandFieldKey, string> = {
  job_title: 'req-title',
  headcount: 'req-headcount',
  required_qualification: 'req-qual',
  expected_intake_date: 'req-intake',
  salary_range: 'req-salary',
  language_requirements: 'req-lang',
  technical_skills: 'req-skills',
  additional_notes: 'req-notes',
};

const DEMAND_FIELD_ORDER: EmployerDemandFieldKey[] = [
  'job_title',
  'headcount',
  'required_qualification',
  'expected_intake_date',
  'salary_range',
  'language_requirements',
  'technical_skills',
  'additional_notes',
];

type EmpTab = 'overview' | 'referrals' | 'requests' | 'phase2' | 'company' | 'help' | 'recruitment';

interface EmployerPortalProps {
  user: PublicUser;
  initialCompany: Company | null;
  health: HealthResponse;
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  onOpenTour: () => void;
  onTourStateChange?: (state: PortalTourState) => void;
  onLogout: () => void;
  onSwitchDemoRole?: (role: UserRole) => void;
  onResetDemo?: () => void;
  demoBusy?: boolean;
  demoNotice?: string;
  onDismissDemoNotice?: () => void;
}

export function EmployerPortal({
  user,
  initialCompany,
  health,
  locale,
  onLocaleChange,
  onOpenTour,
  onTourStateChange,
  onLogout: signOut,
  onSwitchDemoRole,
  onResetDemo,
  demoBusy = false,
  demoNotice = '',
  onDismissDemoNotice,
}: EmployerPortalProps) {
  const isDemoSession = Boolean(user.is_demo);
  const t = TRANSLATIONS[locale];
  const ep = t.employerPortal;
  const gp = t.gradPortal;
  const cp = t.cedecPortal;
  const w = t.wizard;

  const [activeTab, setActiveTab] = useState<EmpTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [company, setCompany] = useState<Company | null>(initialCompany);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [demands, setDemands] = useState<EmployerDemand[]>([]);
  const [maskedPreviewGrads, setMaskedPreviewGrads] = useState<GraduateProfile[]>([]);

  // Referral notes draft map
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [noteFieldErrors, setNoteFieldErrors] = useState<Record<string, boolean>>({});
  const [updatingRefId, setUpdatingRefId] = useState<string | null>(null);
  const [showEmployerGuide, setShowEmployerGuide] = useState(true);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const desk = useRecruitment(locale, loading ? null : referrals, signOut);
  const { onLogout } = desk;
  const [opportunity,setOpportunity]=useState<string>(opportunities[2]);
  const [location,setLocation]=useState('');
  // Request Graduate Talent form
  const [reqForm, setReqForm] = useState({
    job_title: '',
    headcount: '1',
    required_qualification: 'Bachelor Degree or TVET Diploma',
    technical_skills: [] as string[],
    expected_intake_date: '',
    salary_range: '',
    language_requirements: '',
    additional_notes: '',
  });
  const [reqFieldErrors, setReqFieldErrors] = useState<
    Partial<Record<EmployerDemandFieldKey, EmployerDemandFieldErrorCode>>
  >({});
  const [reqTouched, setReqTouched] = useState<
    Partial<Record<EmployerDemandFieldKey, boolean>>
  >({});
  const [submittingReq, setSubmittingReq] = useState(false);

  // Phase 2 Preview filters
  const [p2Skill, setP2Skill] = useState('');
  const [p2Language, setP2Language] = useState('');
  const [p2MaxSalary, setP2MaxSalary] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [comps, refs, dems, previewGrads] = await Promise.all([
        api.listCompanies(),
        api.listReferrals(),
        api.listDemands(),
        api.listGraduates(),
      ]);
      setCompany(comps[0] || initialCompany);
      setReferrals(refs);
      setDemands(dems);
      setMaskedPreviewGrads(previewGrads);
      const nextNotes: Record<string, string> = {};
      for (const r of refs) nextNotes[r.id] = r.employer_notes || '';
      setNoteDrafts(nextNotes);
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : ep.loadError
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleTourNavigate = useCallback((req: TourNavigationRequest) => {
    if (
      req.tab === 'overview' ||
      req.tab === 'referrals' ||
      req.tab === 'requests' ||
      req.tab === 'phase2' ||
      req.tab === 'company' ||
      req.tab === 'help'
    ) {
      setMobileMoreOpen(false);
      setActiveTab(req.tab);
    }
  }, []);

  const hasUnsavedEmpChanges = Boolean(
    reqForm.job_title.trim() ||
      reqForm.technical_skills.length > 0 ||
      reqForm.expected_intake_date ||
      reqForm.additional_notes.trim() ||
      referrals.some((r) => (noteDrafts[r.id] || '') !== (r.employer_notes || ''))
  );

  useEffect(() => {
    onTourStateChange?.({
      role: 'employer',
      ready: !loading,
      activeTab,
      hasActiveModal: mobileMoreOpen,
      hasUnsavedChanges: hasUnsavedEmpChanges,
      navigate: handleTourNavigate,
    });
  }, [
    onTourStateChange,
    loading,
    activeTab,
    mobileMoreOpen,
    hasUnsavedEmpChanges,
    handleTourNavigate,
  ]);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen]);

  const resolveDemandFieldError = (field: EmployerDemandFieldKey): string | undefined => {
    const code = reqFieldErrors[field];
    if (!code) return undefined;
    switch (code) {
      case 'invalid_job_title':
        return ep.errJobTitle;
      case 'invalid_headcount':
        return ep.errHeadcount;
      case 'required_qualification':
        return ep.errRequiredQual;
      case 'required_intake_date':
        return ep.errIntakeDate;
      case 'pdpa_mykad':
        return w.errMyKad;
      default:
        return undefined;
    }
  };

  const updateReqField = <K extends keyof typeof reqForm>(
    field: K,
    value: (typeof reqForm)[K]
  ) => {
    const nextForm = { ...reqForm, [field]: value };
    setReqForm(nextForm);
    setError('');
    const fieldKey = field as EmployerDemandFieldKey;
    if (reqFieldErrors[fieldKey] || reqTouched[fieldKey]) {
      const nextErrors = validateEmployerDemandInput(nextForm);
      setReqFieldErrors((prev) => {
        const updated = { ...prev };
        if (nextErrors[fieldKey]) {
          updated[fieldKey] = nextErrors[fieldKey];
        } else {
          delete updated[fieldKey];
        }
        return updated;
      });
    }
  };

  const handleReqBlur = (field: EmployerDemandFieldKey) => {
    setReqTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateEmployerDemandInput(reqForm);
    setReqFieldErrors((prev) => {
      const updated = { ...prev };
      if (nextErrors[field]) {
        updated[field] = nextErrors[field];
      } else {
        delete updated[field];
      }
      return updated;
    });
  };

  const handleUpdateReferral = async (refId: string, status: ReferralStatus) => {
    const noteText = noteDrafts[refId] || '';
    if (containsSensitiveIdData({ employer_notes: noteText }).blocked) {
      setNoteFieldErrors((prev) => ({ ...prev, [refId]: true }));
      focusFieldById(`emp-note-${refId}`);
      return;
    }
    setNoteFieldErrors((prev) => {
      if (!prev[refId]) return prev;
      const next = { ...prev };
      delete next[refId];
      return next;
    });

    setUpdatingRefId(refId);
    setError('');
    try {
      await api.updateReferral(refId, {
        status,
        employer_notes: noteText,
      });
      setBanner(
        interpolate(ep.referralUpdatedMsg, { status: getReferralStatusLabel(status, locale) })
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : ep.referralUpdateErr
      );
    } finally {
      setUpdatingRefId(null);
    }
  };

  const handleSubmitDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBanner('');

    const validationErrors = validateEmployerDemandInput(reqForm);
    const firstInvalid = DEMAND_FIELD_ORDER.find((f) => Boolean(validationErrors[f]));
    if (firstInvalid) {
      setReqFieldErrors(validationErrors);
      setReqTouched({
        job_title: true,
        headcount: true,
        required_qualification: true,
        expected_intake_date: true,
        salary_range: true,
        language_requirements: true,
        technical_skills: true,
        additional_notes: true,
      });
      focusFieldById(DEMAND_FIELD_IDS[firstInvalid]);
      return;
    }

    setReqFieldErrors({});
    setSubmittingReq(true);
    try {
      await api.createDemand({
        ...(desk.data?.enabled?{opportunity_type:opportunity,workplace_location:location.trim()}:{}),
        job_title: reqForm.job_title.trim(),
        headcount: Number(reqForm.headcount.trim()),
        required_qualification: reqForm.required_qualification,
        technical_skills: reqForm.technical_skills,
        expected_intake_date: reqForm.expected_intake_date,
        salary_range: reqForm.salary_range.trim(),
        language_requirements: reqForm.language_requirements.trim(),
        additional_notes: reqForm.additional_notes.trim(),
      });
      setLocation('');setOpportunity(opportunities[2]);
      setReqForm({
        job_title: '',
        headcount: '1',
        required_qualification: 'Bachelor Degree or TVET Diploma',
        technical_skills: [],
        expected_intake_date: '',
        salary_range: '',
        language_requirements: '',
        additional_notes: '',
      });
      setReqTouched({});
      setBanner(ep.requestSentBanner);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : ep.requestSendErr
      );
    } finally {
      setSubmittingReq(false);
    }
  };

  const underReviewCount = referrals.filter(
    (r) => r.status === 'Referred' || r.status === 'Shortlisted'
  ).length;
  const interviewsCount = referrals.filter((r) => r.status === 'Interview Scheduled').length;
  const activeRequestsCount = demands.filter((d) => d.status !== 'Fulfilled').length;

  const filteredPhase2 = maskedPreviewGrads.filter((g) => {
    if (
      p2Skill &&
      !(g.technical_skills || []).some((s) => s.toLowerCase().includes(p2Skill.toLowerCase()))
    ) {
      return false;
    }
    if (
      p2Language &&
      !(g.languages || []).some((l) => l.toLowerCase().includes(p2Language.toLowerCase()))
    ) {
      return false;
    }
    if (
      p2MaxSalary &&
      g.expected_salary_rm !== null &&
      g.expected_salary_rm > Number(p2MaxSalary)
    ) {
      return false;
    }
    return true;
  });

  const navItems: Array<{
    id: EmpTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'overview',
      label: t.employerNav.overview,
      mobileLabel: t.employerNav.overviewShort,
      icon: LayoutDashboard,
    },
    {
      id: 'referrals',
      label: t.employerNav.referrals,
      mobileLabel: t.employerNav.referralsShort,
      icon: Inbox,
      badge: underReviewCount,
    },
    {
      id: 'requests',
      label: t.employerNav.requests,
      mobileLabel: t.employerNav.requestsShort,
      icon: Briefcase,
    },
    {
      id: 'phase2',
      label: t.employerNav.phase2,
      mobileLabel: t.employerNav.phase2Short,
      icon: FlaskConical,
    },
    {
      id: 'company',
      label: t.employerNav.company,
      mobileLabel: t.employerNav.companyShort,
      icon: Building2,
    },
    {
      id: 'help',
      label: t.employerNav.help,
      mobileLabel: t.employerNav.helpShort,
      icon: HelpCircle,
    },
  ];

  if(desk.data?.enabled) navItems.splice(1,0,{
    id:'recruitment',label:desk.l('Recruitment','Pengambilan'),mobileLabel:desk.l('Jobs','Kerja'),icon:BriefcaseBusiness
  });
  const mobilePrimaryNav = navItems.filter((item) =>
    (desk.data?.enabled?['overview','recruitment','referrals','requests']:['overview','referrals','requests','phase2']).includes(item.id)
  );
  const isMoreTabActive = (desk.data?.enabled && activeTab==='phase2') || activeTab === 'company' || activeTab === 'help';

  return (
    <div className="role-portal employer-portal min-h-screen bg-[#F5F7FA] text-[#102536] pb-24 lg:pb-0">
      {isDemoSession && (
        <DemoModeBanner
          locale={locale}
          currentRole={user.role}
          onSwitchDemoRole={onSwitchDemoRole}
          onResetDemo={desk.data?.isolatedDemo ? onResetDemo : undefined}
          onExitDemo={onLogout}
          demoBusy={demoBusy}
          demoNotice={demoNotice}
          onDismissDemoNotice={onDismissDemoNotice}
        />
      )}

      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[#DFE5EB] bg-white p-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
          <div className="space-y-6">
            <SaharaBrandMark variant="dark"
              locale={locale}
              showSubtitle
              onClick={() => setActiveTab('overview')}
            />

            <div className="rounded-xl border border-[#DFE5EB]/80 bg-[#F5F7FA] p-3.5">
              <p className="text-xs font-medium text-[#008278]">{ep.portalLabel}</p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#102536]">
                {company?.name || user.full_name}
              </p>
              <p className="truncate text-xs text-[#607080]">{user.full_name}</p>
            </div>

            <nav aria-label={ep.navAria} className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E6F7F5] text-[#0D2942] ring-1 ring-inset ring-[#BEECE8]'
                        : 'text-[#607080] hover:bg-[#F5F7FA] hover:text-[#102536]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#008278]' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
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
              className="flex w-full min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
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

        {/* Main Content */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#DFE5EB] bg-white/95 px-3 py-2.5 backdrop-blur-sm sm:px-4 lg:hidden">
            <SaharaBrandMark
              locale={locale}
              size="sm"
              onClick={() => setActiveTab('overview')}
            />
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
              <button
                type="button"
                onClick={() => setMobileMoreOpen(true)}
                aria-label={ep.openMenuAria}
                className="inline-flex h-10 sm:min-h-11 items-center gap-1.5 rounded-lg border border-[#DFE5EB] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.employerNav.menuShort}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label={t.common.signOut}
                className="inline-flex h-10 sm:min-h-11 items-center gap-1.5 rounded-lg border border-[#DFE5EB] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-red-50 hover:text-[#C24141] cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.common.signOutShort}</span>
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 space-y-6">
            {error && (
              <ErrorAlert
                message={error}
                locale={locale}
                onRetry={loadAll}
                onDismiss={() => setError('')}
              />
            )}
            {banner && (
              <SuccessBanner
                message={banner}
                locale={locale}
                onDismiss={() => setBanner('')}
              />
            )}

            {loading ? (
              <LoadingPanel label={ep.loadingLabel} locale={locale} />
            ) : (
              <div key={activeTab} className="sahara-page-enter">
                <Notice desk={desk}/>
                {activeTab==='recruitment'&&<Recruitment desk={desk} company={company?.name||''}/>}
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && (
                  <div className="space-y-8">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <SaharaLogoEmblem size="lg" className="hidden sm:block mt-0.5" alt="" />
                        <div>
                          <p className="text-sm font-semibold text-[#008278]">{ep.overviewKicker}</p>
                          <h1 className="mt-1 text-2xl font-bold text-[#0D2942] sm:text-[1.75rem]">
                            {interpolate(ep.welcome, { name: getFirstName(user.full_name) })}
                          </h1>
                          {company && (
                            <div className="mt-2">
                              <VerificationStatusLabel
                                status={company.verification_status}
                                loiReference={company.loi_reference}
                                locale={locale}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab('referrals')}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-[#006B63] transition-colors whitespace-nowrap cursor-pointer sm:w-auto"
                        >
                          {ep.btnReviewReferrals}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('requests')}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-[#008278]/40 bg-white px-5 py-2.5 text-sm font-semibold text-[#0D2942] hover:bg-[#E6F7F5] transition-colors whitespace-nowrap cursor-pointer sm:w-auto"
                        >
                          {ep.btnRequestTalent}
                        </button>
                      </div>
                    </div>

                    <Summary desk={desk} open={()=>setActiveTab('recruitment')}/>
                    {showEmployerGuide && (
                      <section className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5]/80 p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#008278]">{ep.guideTitle}</p>
                          <button
                            type="button"
                            onClick={() => setShowEmployerGuide(false)}
                            aria-label={ep.guideHideAria}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-white/70 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-[#BEECE8] bg-white/90 p-3.5">
                            <p className="text-xs font-bold text-[#0D2942]">{ep.guide1Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {ep.guide1BodyPrefix} <strong>{t.employerNav.referrals}</strong>{' '}
                              {ep.guide1BodySuffix}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#BEECE8] bg-white/90 p-3.5">
                            <p className="text-xs font-bold text-[#0D2942]">{ep.guide2Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {ep.guide2BodyPrefix} <strong>{t.employerNav.requests}</strong>{' '}
                              {ep.guide2BodySuffix}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={onOpenTour}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#008278] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                          >
                            <Compass className="h-4 w-4" aria-hidden="true" />
                            <span>{gp.takeTourBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowEmployerGuide(false)}
                            className="inline-flex min-h-10 items-center px-2 text-xs font-semibold text-[#607080] hover:text-[#102536] cursor-pointer"
                          >
                            {gp.hideGuideBtn}
                          </button>
                        </div>
                      </section>
                    )}

                    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                      {[
                        { label: ep.kpiIncoming, value: referrals.length },
                        { label: ep.kpiUnderReview, value: underReviewCount },
                        { label: ep.kpiInterviews, value: interviewsCount },
                        { label: ep.kpiActiveRequests, value: activeRequestsCount },
                      ].map((card) => (
                        <div
                          key={card.label}
                          className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs"
                        >
                          <p className="text-xs font-medium leading-snug text-[#607080]">
                            {card.label}
                          </p>
                          <p className="mt-2 font-mono text-2xl font-bold text-[#0D2942] tabular-nums sm:text-3xl">
                            {card.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5] p-5 sm:p-6">
                      <h2 className="text-lg font-bold text-[#0D2942]">{ep.ctaBannerTitle}</h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#607080]">
                        {ep.ctaBannerBody}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('requests')}
                        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer sm:w-auto"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>{ep.sendRequestBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2: GRADUATE REFERRALS */}
                {activeTab === 'referrals' && (
                  <div className="space-y-6">
                    <div data-tour="emp-referrals-section">
                      <p className="text-sm font-semibold text-[#008278]">{ep.referralsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">
                        {interpolate(ep.referralsTitle, { company: company?.name || '' })}
                      </h1>
                      <p className="mt-1 text-sm text-[#607080]">{ep.referralsSubtitle}</p>
                    </div>

                    {referrals.length === 0 ? (
                      <EmptyState
                        title={ep.referralsEmptyTitle}
                        description={ep.referralsEmptyDesc}
                        actionLabel={ep.btnRequestTalent}
                        onAction={() => setActiveTab('requests')}
                      />
                    ) : (
                      <div className="space-y-5">
                        {referrals.map((ref, refIdx) => (
                          <article
                            key={ref.id}
                            className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4 sm:space-y-5"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
                              <div className="min-w-0">
                                <h2 className="text-lg font-bold text-[#102536] break-words">
                                  {ref.graduate_name}
                                </h2>
                                <p className="mt-0.5 text-sm font-semibold text-[#008278] break-words">
                                  {interpolate(ep.recommendedFor, {
                                    position: ref.recommended_position,
                                  })}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                                  {interpolate(ep.cohortReferredMeta, {
                                    qual: getQualificationLabel(
                                      ref.graduate_qualification,
                                      locale
                                    ),
                                    programme: ref.graduate_programme,
                                    year: ref.graduate_graduation_year || cp.tbd,
                                    date: formatLocalizedDate(ref.referred_at, locale),
                                  })}
                                </p>
                              </div>
                              <div className="min-w-0 rounded-xl border border-slate-100 bg-[#F5F7FA]/70 p-3 text-sm text-[#102536] sm:border-0 sm:bg-transparent sm:p-0">
                                <p className="text-xs font-medium text-[#607080]">
                                  {ep.permittedContact}
                                </p>
                                {ref.graduate_email ? (
                                  <>
                                    <p className="mt-0.5 font-medium break-all sm:break-normal">
                                      {ref.graduate_email}
                                    </p>
                                    {ref.graduate_phone && (
                                      <p className="text-xs text-[#607080]">{ref.graduate_phone}</p>
                                    )}
                                  </>
                                ) : (
                                  <p className="mt-0.5 text-xs font-medium text-[#607080]">
                                    {locale === 'bm'
                                      ? 'Maklumat perhubungan dihadkan'
                                      : 'Contact details restricted'}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div
                              data-tour={refIdx === 0 ? 'emp-candidate-info' : undefined}
                              className="grid gap-3 rounded-xl bg-[#F5F7FA] p-3.5 sm:p-4 text-sm sm:grid-cols-2"
                            >
                              <p className="break-words">
                                <strong className="text-[#102536]">{w.summaryTechSkills}</strong>{' '}
                                {(ref.graduate_skills || []).join(' · ') || cp.noneListed}
                              </p>
                              <p className="break-words">
                                <strong className="text-[#102536]">{w.summaryProject}</strong>{' '}
                                {ref.graduate_fyp_title || w.summaryNotSpecified}
                              </p>
                              <p className="sm:col-span-2 break-words">
                                <strong className="text-[#102536]">
                                  {gp.careerCentreNotes}:
                                </strong>{' '}
                                {ref.cedec_notes || gp.noNotesRecorded}
                              </p>
                            </div>

                            <ReferralTimeline status={ref.status} locale={locale} />
                            <ReferralPanel desk={desk} r={ref}/>

                            <div
                              data-tour={refIdx === 0 ? 'emp-recruitment-status' : undefined}
                              className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 sm:items-end"
                            >
                              <div className="sm:col-span-6">
                                <label
                                  htmlFor={`emp-note-${ref.id}`}
                                  className="block text-xs font-semibold text-[#102536]"
                                >
                                  {ep.recruitmentNoteLabel} · {desk.l('Visible to candidate','Dilihat calon')}
                                </label>
                                <input
                                  id={`emp-note-${ref.id}`}
                                  type="text"
                                  aria-invalid={Boolean(noteFieldErrors[ref.id]) || undefined}
                                  aria-describedby={
                                    noteFieldErrors[ref.id]
                                      ? `emp-note-error-${ref.id}`
                                      : undefined
                                  }
                                  value={noteDrafts[ref.id] || ''}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setNoteDrafts((prev) => ({
                                      ...prev,
                                      [ref.id]: nextVal,
                                    }));
                                    if (noteFieldErrors[ref.id]) {
                                      setNoteFieldErrors((prev) => ({
                                        ...prev,
                                        [ref.id]: containsSensitiveIdData({
                                          employer_notes: nextVal,
                                        }).blocked,
                                      }));
                                    }
                                  }}
                                  placeholder={ep.recruitmentNotePlaceholder}
                                  className={`mt-1 min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                    noteFieldErrors[ref.id]
                                      ? 'border-[#C24141]'
                                      : 'border-[#CBD5E1]'
                                  }`}
                                />
                                <InlineFieldError
                                  id={`emp-note-error-${ref.id}`}
                                  message={noteFieldErrors[ref.id] ? w.errMyKad : undefined}
                                />
                              </div>

                              <div className="sm:col-span-4">
                                <label
                                  htmlFor={`emp-status-${ref.id}`}
                                  className="block text-xs font-semibold text-[#102536]"
                                >
                                  {ep.updateProgressLabel}
                                </label>
                                <select
                                  id={`emp-status-${ref.id}`}
                                  value={ref.status}
                                  disabled={updatingRefId === ref.id}
                                  onChange={(e) =>
                                    handleUpdateReferral(
                                      ref.id,
                                      e.target.value as ReferralStatus
                                    )
                                  }
                                  className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base font-semibold text-[#0D2942] sm:text-sm"
                                >
                                  {ALL_REFERRAL_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {getReferralStatusLabel(st, locale)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-2">
                                <button
                                  type="button"
                                  disabled={updatingRefId === ref.id}
                                  onClick={() => handleUpdateReferral(ref.id, ref.status)}
                                  className="min-h-11 w-full rounded-lg bg-[#008278] px-3 py-2 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer sm:text-xs"
                                >
                                  {updatingRefId === ref.id ? ep.savingNote : ep.saveNoteBtn}
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: REQUEST GRADUATE TALENT (HIRING REQUESTS) */}
                {activeTab === 'requests' && (
                  <div className="space-y-8">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{ep.requestsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{ep.requestsTitle}</h1>
                      <p className="mt-1 text-sm text-[#607080]">{ep.requestsSubtitle}</p>
                    </div>

                    {/* Submitted Requests List */}
                    <section className="space-y-3">
                      <h2 className="text-lg font-bold text-[#102536]">
                        {interpolate(ep.submittedRequestsTitle, { count: demands.length })}
                      </h2>
                      {demands.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-bold text-[#102536]">
                              {d.job_title} ({interpolate(ep.neededCount, { count: d.headcount })})
                            </h3>
                            <span className="text-sm font-semibold text-[#008278]">
                              {interpolate(ep.statusPrefix, {
                                status: getDemandStatusLabel(d.status, locale),
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-[#607080]">
                            {interpolate(ep.requestMeta, {
                              intake: d.expected_intake_date,
                              qual: getQualificationLabel(d.required_qualification, locale),
                              date: formatLocalizedDate(d.created_at, locale),
                            })}
                          </p>
                          <RequestDetail desk={desk} d={d}/>
                          <p className="text-xs text-[#607080]">{ep.requestReviewNote}</p>
                        </div>
                      ))}
                    </section>
                    <form
                      data-tour="emp-hiring-requests"
                      onSubmit={handleSubmitDemand}
                      noValidate
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5"
                    >
                      {desk.data?.enabled&&<div className="hire hire-grid">
                        <Select label={desk.l('Opportunity type','Jenis peluang')} locale={locale} options={opportunities} value={opportunity} change={setOpportunity}/>
                        <label>{desk.l('Workplace location','Lokasi kerja')}<input maxLength={140} value={location} onChange={e=>setLocation(e.target.value)}/></label>
                      </div>}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="req-title" className="block text-sm font-semibold">
                            {ep.jobTitleLabel} <span className="text-[#C24141]">*</span>
                          </label>
                          <input
                            id="req-title"
                            type="text"
                            required
                            aria-required="true"
                            aria-invalid={Boolean(reqFieldErrors.job_title) || undefined}
                            aria-describedby={
                              reqFieldErrors.job_title ? 'req-title-error' : undefined
                            }
                            value={reqForm.job_title}
                            onChange={(e) => updateReqField('job_title', e.target.value)}
                            onBlur={() => handleReqBlur('job_title')}
                            placeholder={ep.jobTitlePlaceholder}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base ${
                              reqFieldErrors.job_title ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="req-title-error"
                            message={resolveDemandFieldError('job_title')}
                          />
                        </div>
                        <div>
                          <label htmlFor="req-headcount" className="block text-sm font-semibold">
                            {ep.headcountLabel} <span className="text-[#C24141]">*</span>
                          </label>
                          <input
                            id="req-headcount"
                            type="number"
                            min={1}
                            max={200}
                            step={1}
                            required
                            aria-required="true"
                            aria-invalid={Boolean(reqFieldErrors.headcount) || undefined}
                            aria-describedby={
                              reqFieldErrors.headcount ? 'req-headcount-error' : undefined
                            }
                            value={reqForm.headcount}
                            onChange={(e) => updateReqField('headcount', e.target.value)}
                            onBlur={() => handleReqBlur('headcount')}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base tabular-nums ${
                              reqFieldErrors.headcount ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="req-headcount-error"
                            message={resolveDemandFieldError('headcount')}
                          />
                        </div>
                        <div>
                          <label htmlFor="req-qual" className="block text-sm font-semibold">
                            {ep.requiredQualLabel} <span className="text-[#C24141]">*</span>
                          </label>
                          <select
                            id="req-qual"
                            aria-required="true"
                            aria-invalid={
                              Boolean(reqFieldErrors.required_qualification) || undefined
                            }
                            aria-describedby={
                              reqFieldErrors.required_qualification ? 'req-qual-error' : undefined
                            }
                            value={reqForm.required_qualification}
                            onChange={(e) =>
                              updateReqField('required_qualification', e.target.value)
                            }
                            onBlur={() => handleReqBlur('required_qualification')}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                              reqFieldErrors.required_qualification
                                ? 'border-[#C24141]'
                                : 'border-[#CBD5E1]'
                            }`}
                          >
                            {(
                              [
                                'Bachelor Degree',
                                'TVET Diploma',
                                'SKM Certificate',
                                'Bachelor Degree or TVET Diploma',
                                'Any STEM / TVET Qualification',
                              ] as const
                            ).map((val) => (
                              <option key={val} value={val}>
                                {getQualificationLabel(val, locale)}
                              </option>
                            ))}
                          </select>
                          <InlineFieldError
                            id="req-qual-error"
                            message={resolveDemandFieldError('required_qualification')}
                          />
                        </div>
                        <div>
                          <label htmlFor="req-intake" className="block text-sm font-semibold">
                            {ep.expectedIntakeLabel} <span className="text-[#C24141]">*</span>
                          </label>
                          <input
                            id="req-intake"
                            type="date"
                            required
                            aria-required="true"
                            aria-invalid={
                              Boolean(reqFieldErrors.expected_intake_date) || undefined
                            }
                            aria-describedby={
                              reqFieldErrors.expected_intake_date ? 'req-intake-error' : undefined
                            }
                            value={reqForm.expected_intake_date}
                            onChange={(e) =>
                              updateReqField('expected_intake_date', e.target.value)
                            }
                            onBlur={() => handleReqBlur('expected_intake_date')}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base ${
                              reqFieldErrors.expected_intake_date
                                ? 'border-[#C24141]'
                                : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="req-intake-error"
                            message={resolveDemandFieldError('expected_intake_date')}
                          />
                        </div>
                        <div>
                          <label htmlFor="req-salary" className="block text-sm font-semibold">
                            {ep.salaryRangeOptional}
                          </label>
                          <input
                            id="req-salary"
                            type="text"
                            aria-invalid={Boolean(reqFieldErrors.salary_range) || undefined}
                            aria-describedby={
                              reqFieldErrors.salary_range ? 'req-salary-error' : undefined
                            }
                            value={reqForm.salary_range}
                            onChange={(e) => updateReqField('salary_range', e.target.value)}
                            onBlur={() => handleReqBlur('salary_range')}
                            placeholder={ep.salaryRangePlaceholder}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base ${
                              reqFieldErrors.salary_range ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="req-salary-error"
                            message={resolveDemandFieldError('salary_range')}
                          />
                        </div>
                        <div>
                          <label htmlFor="req-lang" className="block text-sm font-semibold">
                            {ep.langReqOptional}
                          </label>
                          <input
                            id="req-lang"
                            type="text"
                            aria-invalid={
                              Boolean(reqFieldErrors.language_requirements) || undefined
                            }
                            aria-describedby={
                              reqFieldErrors.language_requirements ? 'req-lang-error' : undefined
                            }
                            value={reqForm.language_requirements}
                            onChange={(e) =>
                              updateReqField('language_requirements', e.target.value)
                            }
                            onBlur={() => handleReqBlur('language_requirements')}
                            placeholder={ep.langReqPlaceholder}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base ${
                              reqFieldErrors.language_requirements
                                ? 'border-[#C24141]'
                                : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="req-lang-error"
                            message={resolveDemandFieldError('language_requirements')}
                          />
                        </div>
                      </div>

                      <div>
                        <SkillTagInput
                          id="req-skills"
                          label={ep.techSkillsNeededLabel}
                          tags={reqForm.technical_skills}
                          onChange={(tags) => updateReqField('technical_skills', tags)}
                          suggestions={[
                            'Quality Control',
                            'PLC',
                            'AutoCAD',
                            'Python',
                            'SQL',
                            'Laboratory Testing',
                          ]}
                          locale={locale}
                        />
                        <InlineFieldError
                          id="req-skills-error"
                          message={resolveDemandFieldError('technical_skills')}
                        />
                      </div>

                      <div>
                        <label htmlFor="req-notes" className="block text-sm font-semibold">
                          {ep.additionalNotesOptional}
                        </label>
                        <textarea
                          id="req-notes"
                          rows={2}
                          aria-invalid={Boolean(reqFieldErrors.additional_notes) || undefined}
                          aria-describedby={
                            reqFieldErrors.additional_notes ? 'req-notes-error' : undefined
                          }
                          value={reqForm.additional_notes}
                          onChange={(e) => updateReqField('additional_notes', e.target.value)}
                          onBlur={() => handleReqBlur('additional_notes')}
                          placeholder={ep.additionalNotesPlaceholder}
                          className={`mt-1.5 w-full rounded-lg border px-3.5 py-2 text-base ${
                            reqFieldErrors.additional_notes
                              ? 'border-[#C24141]'
                              : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="req-notes-error"
                          message={resolveDemandFieldError('additional_notes')}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submittingReq}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-3 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer sm:w-auto"
                      >
                        {submittingReq && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{submittingReq ? ep.sendingRequest : ep.submitRequestBtn}</span>
                      </button>
                    </form>


                  </div>
                )}

                {/* TAB 4: TALENT SEARCH (PHASE 2 PREVIEW) */}
                {activeTab === 'phase2' && (
                  <div className="space-y-6">
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                        {ep.phase2Kicker}
                      </p>
                      <h1 className="text-xl font-bold text-[#102536]">{ep.phase2Title}</h1>
                      <p className="text-sm leading-relaxed text-amber-950/90">
                        {ep.phase2DescPrefix} <strong>{t.employerNav.referrals}</strong>
                        {ep.phase2DescSuffix}
                      </p>
                    </div>

                    <div className="grid gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 sm:grid-cols-3">
                      <input
                        type="text"
                        aria-label={ep.p2SkillAria}
                        value={p2Skill}
                        onChange={(e) => setP2Skill(e.target.value)}
                        placeholder={ep.p2SkillPlaceholder}
                        className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-base sm:text-sm"
                      />
                      <input
                        type="text"
                        aria-label={ep.p2LangAria}
                        value={p2Language}
                        onChange={(e) => setP2Language(e.target.value)}
                        placeholder={ep.p2LangPlaceholder}
                        className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-base sm:text-sm"
                      />
                      <input
                        type="number"
                        aria-label={ep.p2SalaryAria}
                        value={p2MaxSalary}
                        onChange={(e) => setP2MaxSalary(e.target.value)}
                        placeholder={ep.p2SalaryPlaceholder}
                        className="min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-base tabular-nums sm:text-sm"
                      />
                    </div>

                    {filteredPhase2.length === 0 ? (
                      <EmptyState title={ep.p2EmptyTitle} description={ep.p2EmptyDesc} />
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        {filteredPhase2.map((g) => (
                          <article
                            key={g.id}
                            className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h2 className="text-base font-bold text-[#102536] break-words">
                                  {g.full_name}
                                </h2>
                                <p className="text-sm text-[#607080] break-words">
                                  {getQualificationLabel(g.qualification_level, locale)}{' '}
                                  {w.summaryInConnector} {g.programme} ·{' '}
                                  {g.graduation_year || cp.tbd}
                                </p>
                              </div>
                              <Lock className="h-4 w-4 shrink-0 text-[#008278]" aria-hidden="true" />
                            </div>
                            <p className="text-xs text-[#607080] break-words">
                              <strong className="text-[#102536]">{cp.skillsLabel}</strong>{' '}
                              {g.technical_skills.join(' · ')}
                            </p>
                            <p className="text-xs text-[#607080] break-words">
                              <strong className="text-[#102536]">{cp.languagesLabel}</strong>{' '}
                              {g.languages.join(', ') || cp.noneListed} ·{' '}
                              <strong className="text-[#102536]">{ep.p2ExpectedSalary}</strong>{' '}
                              {g.expected_salary_rm ? `RM ${g.expected_salary_rm}` : ep.p2NotStated}
                            </p>
                            <p className="rounded-lg bg-[#F5F7FA] px-3 py-2 text-xs text-[#607080] break-words">
                              {interpolate(ep.p2ContactHidden, {
                                email: g.email,
                                phone: g.phone,
                              })}
                            </p>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: COMPANY PROFILE */}
                {activeTab === 'company' && company && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{ep.companyKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{company.name}</h1>
                    </div>

                    <div
                      data-tour="emp-company-profile"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4 text-sm"
                    >
                      <VerificationStatusLabel
                        status={company.verification_status}
                        loiReference={company.loi_reference}
                        locale={locale}
                      />
                      <p>
                        <strong>{ep.industrySectorLabel}</strong> {company.industry_sector}
                      </p>
                      <p>
                        <strong>{ep.locationLabel}</strong> {company.location}
                      </p>
                      <p className="break-words">
                        <strong>{ep.primaryContactLabel}</strong> {company.contact_person} (
                        {company.contact_email})
                      </p>
                      <p>
                        <strong>{ep.reviewedByCentreLabel}</strong>{' '}
                        {company.reviewed_by || ep.pendingReviewFallback} (
                        {formatLocalizedDate(company.reviewed_at, locale)})
                      </p>
                      <div className="flex items-start gap-2.5 rounded-xl bg-[#F5F7FA] p-4 text-xs text-[#607080]">
                        <ShieldCheck
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{ep.companySafetyNote}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: HELP */}
                {activeTab === 'help' && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{ep.helpKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{ep.helpTitle}</h1>
                    </div>
                    <div
                      data-tour="emp-help-replay"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4"
                    >
                      <p className="text-xs text-[#607080]">{ep.helpLanguageNote}</p>
                      <div className="border-t border-slate-100 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <p className="text-sm text-[#607080]">{ep.helpTourBody}</p>
                        <button
                          type="button"
                          onClick={onOpenTour}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#008278]/40 bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] cursor-pointer sm:w-auto"
                        >
                          <Compass className="h-4 w-4" aria-hidden="true" />
                          <span>{gp.replayTourBtn}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </main>
          <PortalSocialFooter
            locale={locale}
            placement="employer_portal"
            maxWidthClass="max-w-5xl"
          />
        </div>
      </div>

      {/* Mobile "More" Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ep.mobileMoreAria}
          className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-end bg-[#102536]/50 lg:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="sahara-sheet-panel w-full max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white p-5 pb-7 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#008278]">{ep.portalLabel}</p>
                <p className="truncate text-base font-bold text-[#102536]">
                  {company?.name || user.full_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label={t.nav.closeMenu}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {desk.data?.enabled&&<button className="flex w-full min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold" onClick={()=>{setActiveTab('phase2');setMobileMoreOpen(false)}}><FlaskConical size={18}/>{t.employerNav.phase2}</button>}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('company');
                  setMobileMoreOpen(false);
                }}
                className={`flex w-full min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer ${
                  activeTab === 'company'
                    ? 'bg-[#E6F7F5] text-[#0D2942]'
                    : 'text-[#102536] hover:bg-[#F5F7FA]'
                }`}
              >
                <Building2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t.employerNav.company}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('help');
                  setMobileMoreOpen(false);
                }}
                className={`flex w-full min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer ${
                  activeTab === 'help'
                    ? 'bg-[#E6F7F5] text-[#0D2942]'
                    : 'text-[#102536] hover:bg-[#F5F7FA]'
                }`}
              >
                <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t.employerNav.help}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onOpenTour();
                }}
                className="flex w-full min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <Compass className="h-5 w-5 shrink-0 text-[#008278]" aria-hidden="true" />
                <span>{t.common.replayTour}</span>
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              <StorageStatusNote
                isDemoMode={isDemoSession}
                storageLabel={health.storage_label}
                locale={locale}
              />
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onLogout();
                }}
                className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#C24141] cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{t.common.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav (5 clear touch targets) */}
      <nav
        aria-label={ep.mobileNavAria}
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#DFE5EB] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMoreOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-[#0D2942]' : 'text-[#607080]'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[#008278]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#008278] px-1 font-mono text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full leading-none">{item.mobileLabel}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-expanded={mobileMoreOpen}
            className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold cursor-pointer ${
              isMoreTabActive || mobileMoreOpen ? 'text-[#0D2942]' : 'text-[#607080]'
            }`}
          >
            {isMoreTabActive && (
              <span
                className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[#008278]"
                aria-hidden="true"
              />
            )}
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span className="truncate max-w-full leading-none">{t.employerNav.moreShort}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
