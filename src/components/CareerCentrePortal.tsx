import { VacancyAnnouncements } from './recruitment/Recruitment';
import { useRecruitment, Notice, Summary } from './recruitment/common';
import { BatchReferrals, RelationshipField, RequestDetail, StageFilters } from './recruitment/Officer';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PortalTourState, TourNavigationRequest } from './ProductTour';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/apiClient';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  getAvailabilityLabel,
  getCompanyCategoryLabel,
  getDemandStatusLabel,
  getEmploymentStatusLabel,
  getLocationLabel,
  getQualificationLabel,
  getReferralStatusLabel,
  getTranscriptStatusLabel,
  interpolate,
  localizeErrorMessage,
  type Locale,
} from '../shared/i18n';
import {
  ALL_REFERRAL_STATUSES,
  EMPLOYMENT_STATUS_OPTIONS,
  SABAH_LOCATIONS,
  canReceiveReferral,
  containsSensitiveIdData,
  getFirstName,
  isProfileRequiringUpdate,
  validateCompanyVerificationFields,
  validateNewCompanyInput,
  type CompanyVerificationFieldKey,
  type NewCompanyFieldErrorCode,
  type NewCompanyFieldKey,
} from '../shared/logic';
import type {
  AnalyticsSummary,
  Company,
  DemandStatus,
  EmployerDemand,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  Referral,
  ReferralStatus,
  UserRole,
} from '../shared/types';
import {
  ConfirmDialog,
  DemoModeBanner,
  EmptyState,
  EmploymentStatusLabel,
  PortalSocialFooter,
  ErrorAlert,
  InlineFieldError,
  LanguageToggle,
  LoadingPanel,
  ReferralTimeline,
  SaharaBrandMark,
  SaharaLogoEmblem,
  StorageStatusNote,
  SuccessBanner,
  TermHint,
  VerificationStatusLabel,
  focusFieldById,
} from './SharedUI';

type NewCompanyStoredError = NewCompanyFieldErrorCode | { serverRaw: string };
type ReviewFieldKey = CompanyVerificationFieldKey | 'revocation_reason';

const NEW_COMPANY_FIELD_IDS: Record<NewCompanyFieldKey, string> = {
  name: 'new-comp-name',
  industry_sector: 'new-comp-sector',
  location: 'new-comp-location',
  contact_person: 'new-comp-contact',
  contact_email: 'new-comp-email',
  contact_phone: 'new-comp-phone',
};

const NEW_COMPANY_FIELD_ORDER: NewCompanyFieldKey[] = [
  'name',
  'industry_sector',
  'location',
  'contact_person',
  'contact_email',
  'contact_phone',
];

const REVIEW_FIELD_IDS: Record<ReviewFieldKey, string> = {
  background_checked: 'rev-bg-check',
  loi_reference: 'rev-loi',
  reviewed_by: 'rev-officer',
  safety_scope_notes: 'rev-notes',
  revocation_reason: 'rev-revoke-reason',
};

type CedecTab =
  | 'overview'
  | 'graduates'
  | 'companies'
  | 'referrals'
  | 'requests'
  | 'reports'
  | 'help';

interface CareerCentrePortalProps {
  user: PublicUser;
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

export function CareerCentrePortal({
  user,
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
}: CareerCentrePortalProps) {
  const isDemoSession = Boolean(user.is_demo);
  const t = TRANSLATIONS[locale];
  const cp = t.cedecPortal;
  const gp = t.gradPortal;
  const wz = t.wizard;

  const [activeTab, setActiveTab] = useState<CedecTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [graduates, setGraduates] = useState<GraduateProfile[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const desk = useRecruitment(locale, loading ? null : referrals, signOut);
  const { onLogout } = desk;
  const [stage,setStage]=useState(''),[preference,setPreference]=useState(''),[requestTarget,setTarget]=useState('');
  const [demands, setDemands] = useState<EmployerDemand[]>([]);

  // Graduate database filters
  const [searchQ, setSearchQ] = useState('');
  const [filterProgramme, setFilterProgramme] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [filterInstitution, setFilterInstitution] = useState('');
  const [filterQualification, setFilterQualification] = useState('');
  const [filterSkill, setFilterSkill] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterAvailability, setFilterAvailability] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'completion'>('updated');
  const [gradViewMode, setGradViewMode] = useState<'table' | 'cards'>('table');
  const [showOfficerGuide, setShowOfficerGuide] = useState(true);
  const [showAllMetrics, setShowAllMetrics] = useState(false);
  const [showRevokeSection, setShowRevokeSection] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [selectedGraduate, setSelectedGraduate] = useState<GraduateProfile | null>(null);
  const [gradDrawerTab, setGradDrawerTab] = useState<
    'overview' | 'education' | 'skills' | 'status' | 'referrals'
  >('overview');

  // Companies state
  const [companySubTab, setCompanySubTab] = useState<'verified' | 'pending' | 'revoked'>('verified');
  const [reviewingCompany, setReviewingCompany] = useState<Company | null>(null);
  const [reviewForm, setReviewForm] = useState({
    background_checked: false,
    loi_reference: '',
    reviewed_by: user.full_name,
    safety_scope_notes: '',
    revocation_reason: '',
  });
  const [reviewError, setReviewError] = useState('');
  const [reviewFieldErrors, setReviewFieldErrors] = useState<
    Partial<Record<ReviewFieldKey, string>>
  >({});
  const [confirmCompanyAction, setConfirmCompanyAction] = useState<'approve' | 'revoke' | null>(
    null
  );
  const [companyBusy, setCompanyBusy] = useState(false);
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [addingCompany, setAddingCompany] = useState(false);
  const [newCompanyForm, setNewCompanyForm] = useState({
    name: '',
    industry_sector: '',
    location: '',
    contact_person: '',
    contact_email: '',
    contact_phone: '',
  });
  const [newCompanyErrors, setNewCompanyErrors] = useState<
    Partial<Record<NewCompanyFieldKey, NewCompanyStoredError>>
  >({});
  const [newCompanyTouched, setNewCompanyTouched] = useState<
    Partial<Record<NewCompanyFieldKey, boolean>>
  >({});

  // Guided 3-step Referral Wizard state
  const [refStep, setRefStep] = useState(1);
  const [refGradId, setRefGradId] = useState('');
  const [refCompanyId, setRefCompanyId] = useState('');
  const [refPosition, setRefPosition] = useState('');

  const handleTourNavigate = useCallback((req: TourNavigationRequest) => {
    if (
      req.tab === 'overview' ||
      req.tab === 'graduates' ||
      req.tab === 'companies' ||
      req.tab === 'referrals' ||
      req.tab === 'requests' ||
      req.tab === 'reports' ||
      req.tab === 'help'
    ) {
      setMobileMoreOpen(false);
      setActiveTab(req.tab);
    }
  }, []);

  const hasActiveCedecModal = Boolean(
    selectedGraduate || reviewingCompany || confirmCompanyAction || mobileMoreOpen
  );
  const hasUnsavedCedecChanges = Boolean(
    showAddCompany ||
      reviewingCompany ||
      refGradId ||
      refCompanyId ||
      refPosition.trim() ||
      newCompanyForm.name.trim() ||
      newCompanyForm.contact_email.trim()
  );

  useEffect(() => {
    onTourStateChange?.({
      role: 'cedec_admin',
      ready: !loading && Boolean(analytics),
      activeTab,
      hasActiveModal: hasActiveCedecModal,
      hasUnsavedChanges: hasUnsavedCedecChanges,
      navigate: handleTourNavigate,
    });
  }, [
    onTourStateChange,
    loading,
    analytics,
    activeTab,
    hasActiveCedecModal,
    hasUnsavedCedecChanges,
    handleTourNavigate,
  ]);
  const [refNotes, setRefNotes] = useState('');
  const [refSending, setRefSending] = useState(false);
  const refSendingRef = useRef(false);
  const [refError, setRefError] = useState('');
  const [refFieldErrors, setRefFieldErrors] = useState<{
    graduate?: boolean;
    company?: boolean;
    position?: 'required' | 'pdpa_mykad';
    notes?: 'pdpa_mykad';
  }>({});

  // Reports export filters
  const [reportStage, setReportStage] = useState('');
  const [reportPreference, setReportPreference] = useState('');
  const [reportYear, setReportYear] = useState('');
  const [reportProgramme, setReportProgramme] = useState('');
  const [reportQual, setReportQual] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [anRes, grads, comps, refs, dems] = await Promise.all([
        api.getAnalytics(),
        api.listGraduates(),
        api.listCompanies(),
        api.listReferrals(),
        api.listDemands(),
      ]);
      setAnalytics(anRes.analytics || null);
      setGraduates(grads);
      setCompanies(comps);
      setReferrals(refs);
      setDemands(dems);
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.loadError
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!selectedGraduate && !reviewingCompany && !mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (reviewingCompany && !companyBusy) {
        setReviewingCompany(null);
      } else if (selectedGraduate) {
        setSelectedGraduate(null);
      } else if (mobileMoreOpen) {
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGraduate, reviewingCompany, mobileMoreOpen, companyBusy]);

  const filteredGraduates = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const list = graduates.filter((g) => {
      const meta=desk.data?.stages?.find(s=>s.id===g.id);
      if(stage && meta?.academic_stage!==stage) return false;
      if(preference && meta?.opportunity_preference!==preference) return false;
      if (q) {
        const text = [
          g.full_name, g.faculty, g.qualification_level, ...(g.practical_skills||[]), g.preferred_field,
          g.programme,
          g.institution,
          ...(g.technical_skills || []),
          g.fyp_title,
        ]
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      if (filterProgramme && !g.programme.toLowerCase().includes(filterProgramme.toLowerCase())) {
        return false;
      }
      if (filterYear && String(g.graduation_year || '') !== filterYear) return false;
      if (filterStatus) {
        if (filterStatus === 'Needs Update') {
          if (!isProfileRequiringUpdate(g)) return false;
        } else if (g.employment_status !== filterStatus) {
          return false;
        }
      }
      if (
        filterInstitution &&
        !g.institution.toLowerCase().includes(filterInstitution.toLowerCase())
      ) {
        return false;
      }
      if (filterQualification && g.qualification_level !== filterQualification) return false;
      if (
        filterSkill &&
        ![...(g.technical_skills || []), ...(g.practical_skills || [])].some((s) =>
          s.toLowerCase().includes(filterSkill.toLowerCase())
        )
      ) {
        return false;
      }
      if (
        filterLocation &&
        !g.preferred_location.toLowerCase().includes(filterLocation.toLowerCase())
      ) {
        return false;
      }
      if (
        filterAvailability &&
        !g.availability.toLowerCase().includes(filterAvailability.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.full_name.localeCompare(b.full_name);
      if (sortBy === 'completion') return b.completion_score - a.completion_score;
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [
    graduates,
    searchQ,
    filterProgramme,
    filterYear,
    filterStatus,
    filterInstitution,
    filterQualification,
    filterSkill,
    filterLocation,
    filterAvailability,stage,preference,desk.data,
    sortBy,
  ]);

  const clearGraduateFilters = () => {
    setSearchQ('');
    setFilterProgramme('');
    setFilterYear('');
    setFilterStatus('');
    setFilterInstitution('');
    setFilterQualification('');
    setFilterSkill('');
    setFilterLocation('');
    setFilterAvailability('');setStage('');setPreference('');setTarget('');
  };

  const startReferralForGraduate = (grad: GraduateProfile) => {
    setRefGradId(grad.id);
    setRefStep(2);
    setRefError('');
    setRefFieldErrors({});
    setSelectedGraduate(null);
    setActiveTab('referrals');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resolveReviewFieldError = (field: ReviewFieldKey): string | undefined => {
    const raw = reviewFieldErrors[field];
    if (!raw) return undefined;
    if (raw === 'revoke_reason') return cp.revokeReasonErr;
    if (raw === 'pdpa_mykad') return wz.errMyKad;
    return localizeErrorMessage(raw, locale);
  };

  const clearReviewFieldError = (field: ReviewFieldKey) => {
    setReviewFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const openCompanyReview = (company: Company) => {
    setReviewingCompany(company);
    setShowRevokeSection(company.verification_status === 'revoked');
    setReviewForm({
      background_checked: company.background_checked,
      loi_reference: company.loi_reference || '',
      reviewed_by: company.reviewed_by || user.full_name,
      safety_scope_notes: company.safety_scope_notes || '',
      revocation_reason: company.revocation_reason || '',
    });
    setReviewError('');
    setReviewFieldErrors({});
  };

  const handleRequestApproveCompany = () => {
    setReviewError('');
    const check = validateCompanyVerificationFields({
      background_checked: reviewForm.background_checked,
      loi_reference: reviewForm.loi_reference,
      reviewed_by: reviewForm.reviewed_by,
      safety_scope_notes: reviewForm.safety_scope_notes,
    });
    const nextErrors: Partial<Record<ReviewFieldKey, string>> = { ...check.fieldErrors };
    for (const key of ['loi_reference', 'reviewed_by', 'safety_scope_notes'] as const) {
      if (!nextErrors[key] && containsSensitiveIdData({ [key]: reviewForm[key] }).blocked) {
        nextErrors[key] = 'pdpa_mykad';
      }
    }

    const approveOrder: CompanyVerificationFieldKey[] = [
      'background_checked',
      'loi_reference',
      'reviewed_by',
      'safety_scope_notes',
    ];
    const firstInvalid = approveOrder.find((f) => Boolean(nextErrors[f]));
    if (firstInvalid) {
      setReviewFieldErrors(nextErrors);
      focusFieldById(REVIEW_FIELD_IDS[firstInvalid]);
      return;
    }
    setReviewFieldErrors({});
    setConfirmCompanyAction('approve');
  };

  const handleRequestRevokeCompany = () => {
    setReviewError('');
    const trimmedReason = reviewForm.revocation_reason.trim();
    if (trimmedReason.length < 6) {
      setReviewFieldErrors((prev) => ({ ...prev, revocation_reason: 'revoke_reason' }));
      focusFieldById('rev-revoke-reason');
      return;
    }
    if (containsSensitiveIdData({ revocation_reason: trimmedReason }).blocked) {
      setReviewFieldErrors((prev) => ({ ...prev, revocation_reason: 'pdpa_mykad' }));
      focusFieldById('rev-revoke-reason');
      return;
    }
    clearReviewFieldError('revocation_reason');
    setConfirmCompanyAction('revoke');
  };

  const executeCompanyDecision = async () => {
    if (!reviewingCompany || !confirmCompanyAction) return;
    setCompanyBusy(true);
    setReviewError('');
    try {
      if (confirmCompanyAction === 'approve') {
        await api.reviewCompany(reviewingCompany.id, {
          action: 'approve',
          background_checked: reviewForm.background_checked,
          loi_reference: reviewForm.loi_reference.trim(),
          reviewed_by: reviewForm.reviewed_by.trim(),
          safety_scope_notes: reviewForm.safety_scope_notes.trim(),
        });
        setBanner(
          interpolate(cp.companyApprovedBanner, {
            company: reviewingCompany.name,
            loi: reviewForm.loi_reference.trim(),
          })
        );
        setCompanySubTab('verified');
      } else {
        await api.reviewCompany(reviewingCompany.id, {
          action: 'revoke',
          revocation_reason: reviewForm.revocation_reason.trim(),
          reviewed_by: reviewForm.reviewed_by.trim(),
        });
        setBanner(
          interpolate(cp.companyRevokedBanner, {
            company: reviewingCompany.name,
          })
        );
        setCompanySubTab('revoked');
      }
      setConfirmCompanyAction(null);
      setReviewingCompany(null);
      await loadAll();
    } catch (err) {
      setReviewError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.companyUpdateErr
      );
      setConfirmCompanyAction(null);
    } finally {
      setCompanyBusy(false);
    }
  };

  const resolveNewCompanyFieldError = (field: NewCompanyFieldKey): string | undefined => {
    const raw = newCompanyErrors[field];
    if (!raw) return undefined;
    if (typeof raw === 'object' && 'serverRaw' in raw) {
      return localizeErrorMessage(raw.serverRaw, locale);
    }
    switch (raw) {
      case 'required_name':
        return cp.errCompanyName;
      case 'required_sector':
        return cp.errIndustrySector;
      case 'required_location':
        return cp.errCompanyLocation;
      case 'required_contact_person':
        return cp.errContactPerson;
      case 'invalid_contact_email':
        return cp.errContactEmail;
      case 'pdpa_mykad':
        return wz.errMyKad;
      default:
        return undefined;
    }
  };

  const updateNewCompanyField = (field: NewCompanyFieldKey, value: string) => {
    const nextForm = { ...newCompanyForm, [field]: value };
    setNewCompanyForm(nextForm);
    setError('');
    if (newCompanyErrors[field] || newCompanyTouched[field]) {
      const nextErrors = validateNewCompanyInput(nextForm);
      setNewCompanyErrors((prev) => {
        const updated = { ...prev };
        if (nextErrors[field]) {
          updated[field] = nextErrors[field];
        } else {
          delete updated[field];
        }
        return updated;
      });
    }
  };

  const handleNewCompanyBlur = (field: NewCompanyFieldKey) => {
    setNewCompanyTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateNewCompanyInput(newCompanyForm);
    setNewCompanyErrors((prev) => {
      const updated = { ...prev };
      if (nextErrors[field]) {
        updated[field] = nextErrors[field];
      } else {
        delete updated[field];
      }
      return updated;
    });
  };

  const closeAddCompanyForm = () => {
    setShowAddCompany(false);
    setNewCompanyErrors({});
    setNewCompanyTouched({});
  };

  const handleAddCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const validationErrors = validateNewCompanyInput(newCompanyForm);
    const firstInvalid = NEW_COMPANY_FIELD_ORDER.find((f) => Boolean(validationErrors[f]));
    if (firstInvalid) {
      setNewCompanyErrors(validationErrors);
      setNewCompanyTouched({
        name: true,
        industry_sector: true,
        location: true,
        contact_person: true,
        contact_email: true,
        contact_phone: true,
      });
      focusFieldById(NEW_COMPANY_FIELD_IDS[firstInvalid]);
      return;
    }

    setNewCompanyErrors({});
    setAddingCompany(true);
    try {
      await api.createCompany({
        name: newCompanyForm.name.trim(),
        industry_sector: newCompanyForm.industry_sector.trim(),
        location: newCompanyForm.location.trim(),
        contact_person: newCompanyForm.contact_person.trim(),
        contact_email: newCompanyForm.contact_email.trim(),
        contact_phone: newCompanyForm.contact_phone.trim(),
      });
      closeAddCompanyForm();
      setNewCompanyForm({
        name: '',
        industry_sector: '',
        location: '',
        contact_person: '',
        contact_email: '',
        contact_phone: '',
      });
      setCompanySubTab('pending');
      setBanner(cp.companyAddedMsg);
      await loadAll();
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 409 || /already exists/i.test(err.message))
      ) {
        setNewCompanyErrors((prev) => ({ ...prev, name: { serverRaw: err.message } }));
        focusFieldById('new-comp-name');
        return;
      }
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.companyAddErr
      );
    } finally {
      setAddingCompany(false);
    }
  };

  const handleCreateReferral = async () => {
    if (refSendingRef.current) return;
    setRefError('');
    refSendingRef.current = true;
    setRefSending(true);
    try {
      const created = await api.createReferral({
        graduate_id: refGradId,
        company_id: refCompanyId,
        recommended_position: refPosition.trim(),
        cedec_notes: refNotes.trim(),
      });
      setBanner(
        interpolate(cp.refSentBanner, {
          graduate: created.graduate_name,
          company: created.company_name,
          position: created.recommended_position,
        })
      );
      setRefStep(1);
      setRefGradId('');
      setRefCompanyId('');
      setRefPosition('');
      setRefNotes('');
      await loadAll();
    } catch (err) {
      setRefError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.refSendErr
      );
    } finally {
      refSendingRef.current = false;
      setRefSending(false);
    }
  };

  const handleUpdateReferralStatus = async (refId: string, status: ReferralStatus) => {
    try {
      await api.updateReferral(refId, { status });
      setBanner(
        interpolate(cp.refStatusUpdatedBanner, {
          status: getReferralStatusLabel(status, locale),
        })
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.refStatusUpdateErr
      );
    }
  };

  const handleUpdateDemandStatus = async (demandId: string, status: DemandStatus) => {
    try {
      await api.updateDemandStatus(demandId, status);
      setBanner(
        interpolate(cp.demandUpdatedBanner, {
          status: getDemandStatusLabel(status, locale),
        })
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.demandUpdateErr
      );
    }
  };

  const filteredReportGraduates = useMemo(() => {
    return graduates.filter((g) => {
      if (desk.data?.enabled && (reportStage || reportPreference)) {
        const row = desk.data.stages.find(s => s.id === g.id);
        if (reportStage && row?.academic_stage !== reportStage) return false;
        if (reportPreference && row?.opportunity_preference !== reportPreference) return false;
      }
      if (reportYear && String(g.graduation_year || '') !== reportYear) return false;
      if (reportProgramme && !g.programme.toLowerCase().includes(reportProgramme.toLowerCase())) {
        return false;
      }
      if (reportQual && g.qualification_level !== reportQual) return false;
      if (reportStatus === 'Not Confirmed Yet' ? !!g.employment_status : reportStatus && g.employment_status !== reportStatus) return false;
      return true;
    });
  }, [graduates, reportYear, reportProgramme, reportQual, reportStatus, reportStage, reportPreference, desk.data]);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError('');
    try {
      const csvText = await api.downloadGraduatesCsv({
        year: reportYear,
        programme: reportProgramme,
        qualification: reportQual,
        status: reportStatus,
        ...(desk.data?.enabled ? {stage: reportStage, preference: reportPreference} : {}),
      });
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sahara-institutional-graduates-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBanner(cp.csvDownloadedMsg);
    } catch (err) {
      setError(
        err instanceof ApiError ? localizeErrorMessage(err.message, locale) : cp.csvExportErr
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const navItems: Array<{
    id: CedecTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      id: 'overview',
      label: t.cedecNav.overview,
      mobileLabel: t.cedecNav.overviewShort,
      icon: LayoutDashboard,
    },
    {
      id: 'graduates',
      label: t.cedecNav.graduates,
      mobileLabel: t.cedecNav.graduatesShort,
      icon: Users,
      count: graduates.length,
    },
    {
      id: 'companies',
      label: t.cedecNav.companies,
      mobileLabel: t.cedecNav.companiesShort,
      icon: Building2,
      count: analytics?.pending_companies || undefined,
    },
    {
      id: 'referrals',
      label: t.cedecNav.referrals,
      mobileLabel: t.cedecNav.referralsShort,
      icon: Send,
      count: analytics?.active_referrals || undefined,
    },
    {
      id: 'requests',
      label: t.cedecNav.requests,
      mobileLabel: t.cedecNav.requestsShort,
      icon: Briefcase,
      count: analytics?.open_employer_requests || undefined,
    },
    {
      id: 'reports',
      label: t.cedecNav.reports,
      mobileLabel: t.cedecNav.reportsShort,
      icon: FileSpreadsheet,
    },
    {
      id: 'help',
      label: t.cedecNav.help,
      mobileLabel: t.cedecNav.helpShort,
      icon: HelpCircle,
    },
  ];

  const mobilePrimaryTabs = navItems.slice(0, 4);
  const mobileOverflowTabs = navItems.slice(4);
  const isOverflowTabActive =
    activeTab === 'requests' || activeTab === 'reports' || activeTab === 'help';

  const selectCedecTab = (tab: CedecTab) => {
    setActiveTab(tab);
    setMobileMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedRefGrad = graduates.find((g) => g.id === refGradId) || null;
  const selectedRefComp = companies.find((c) => c.id === refCompanyId) || null;
  const companiesInSubTab = companies.filter((c) => c.verification_status === companySubTab);

  const refStepTitles = [cp.refStep1, cp.refStep2, cp.refStep3];

  return (
    <div className="role-portal officer-portal min-h-screen bg-[#F5F7FA] text-[#102536] pb-24 lg:pb-0">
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
              showSubtitle
              locale={locale}
              onClick={() => setActiveTab('overview')}
            />

            <div className="rounded-xl border border-[#DFE5EB]/80 bg-[#F5F7FA] p-3.5">
              <p className="text-xs font-medium text-[#008278]">{cp.portalLabel}</p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#102536]">{user.full_name}</p>
              <p className="truncate text-xs text-[#607080]">{user.email}</p>
            </div>

            <nav aria-label={cp.navAria} className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E6F7F5] text-[#0D2942] ring-1 ring-inset ring-[#BEECE8]'
                        : 'text-[#607080] hover:bg-[#F5F7FA] hover:text-[#102536]'
                    }`}
                  >
                    <span className="flex items-center gap-3 truncate">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-[#008278]' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#008278] tabular-nums">
                        {item.count}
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

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#DFE5EB] bg-white/95 px-3 py-2.5 backdrop-blur-sm lg:hidden">
            <SaharaBrandMark
              size="sm"
              locale={locale}
              onClick={() => selectCedecTab('overview')}
            />
            <div className="flex items-center gap-1.5">
              <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
              <button
                type="button"
                onClick={() => setMobileMoreOpen(true)}
                aria-label={cp.openMoreAria}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-2.5 text-xs font-semibold text-[#607080] cursor-pointer"
              >
                <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.cedecNav.menuShort}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label={t.common.signOut}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-2.5 text-xs font-semibold text-[#102536] cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{t.common.signOutShort}</span>
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 space-y-6">
            {error && (
              <ErrorAlert
                message={error}
                locale={locale}
                onRetry={loadAll}
                onDismiss={() => setError('')}
              />
            )}
            {banner && (
              <SuccessBanner message={banner} locale={locale} onDismiss={() => setBanner('')} />
            )}

            {loading ? (
              <LoadingPanel label={cp.loadingLabel} locale={locale} />
            ) : (
              <div key={activeTab} className="sahara-page-enter">
                <Notice desk={desk}/>
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && analytics && (
                  <div className="space-y-6 sm:space-y-8">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                      <div className="flex items-start gap-3.5">
                        <SaharaLogoEmblem size="lg" className="hidden sm:block mt-0.5" alt="" />
                        <div>
                          <p className="text-sm font-semibold text-[#008278]">
                            {isDemoSession ? cp.overviewKickerDemo : cp.overviewKickerLive}
                          </p>
                          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.75rem]">
                            {interpolate(cp.welcomeBack, { name: getFirstName(user.full_name) })}
                          </h1>
                        </div>
                      </div>

                      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap xl:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => selectCedecTab('graduates')}
                          className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-4 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-[#006B63] transition-colors whitespace-nowrap sm:col-span-1 cursor-pointer"
                        >
                          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{cp.btnFindGraduates}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCompanySubTab('pending');
                            selectCedecTab('companies');
                          }}
                          className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#DFE5EB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0D2942] hover:border-[#008278]/40 hover:bg-[#E6F7F5] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {cp.btnReviewCompanies}
                        </button>
                        <button
                          type="button"
                          onClick={() => selectCedecTab('referrals')}
                          className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#DFE5EB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0D2942] hover:border-[#008278]/40 hover:bg-[#E6F7F5] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {cp.btnCreateReferral}
                        </button>
                        <button
                          type="button"
                          onClick={() => selectCedecTab('reports')}
                          className="col-span-2 inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#DFE5EB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0D2942] hover:border-[#008278]/40 hover:bg-[#E6F7F5] transition-colors whitespace-nowrap sm:col-span-1 cursor-pointer"
                        >
                          {cp.btnDownloadReport}
                        </button>
                      </div>
                    </div>

                    <Summary desk={desk}/>
                    <VacancyAnnouncements desk={desk}/>
                    {desk.data?.enabled === false && <p className="hire hire-inset" role="status">{desk.l('Recruitment is disabled for institutional accounts. Ask the administrator to verify the recruitment migration and enable SAHARA_RECRUITMENT.','Pengambilan dinyahaktifkan untuk akaun institusi. Minta pentadbir menyemak migrasi pengambilan dan mengaktifkan SAHARA_RECRUITMENT.')}</p>}
                    {/* Dismissible First-Time Officer Quick-Start Guide */}
                    {showOfficerGuide && (
                      <section className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5]/80 p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#008278]">{cp.guideTitle}</p>
                          <button
                            type="button"
                            onClick={() => setShowOfficerGuide(false)}
                            aria-label={cp.guideHideAria}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-white/70 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3 sm:gap-3">
                          <div className="rounded-xl border border-[#BEECE8] bg-white/90 p-3.5">
                            <p className="text-xs font-bold text-[#0D2942]">{cp.guide1Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {cp.guide1Body}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#BEECE8] bg-white/90 p-3.5">
                            <p className="text-xs font-bold text-[#0D2942]">{cp.guide2Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {cp.guide2Body}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#BEECE8] bg-white/90 p-3.5">
                            <p className="text-xs font-bold text-[#0D2942]">{cp.guide3Title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#607080]">
                              {cp.guide3Body}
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
                            <span>{gp.takeTourBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowOfficerGuide(false)}
                            className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[#607080] hover:text-[#102536] cursor-pointer"
                          >
                            {gp.hideGuideBtn}
                          </button>
                        </div>
                      </section>
                    )}

                    {/* 4 Primary Headline Metrics */}
                    <div
                      data-tour="cedec-overview-kpis"
                      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
                    >
                      {[
                        { label: cp.kpiTotalGrads, value: analytics.total_graduates },
                        { label: cp.kpiSeeking, value: analytics.seeking_employment },
                        { label: cp.kpiActiveReferrals, value: analytics.active_referrals },
                        { label: cp.kpiAwaitingReview, value: analytics.pending_companies },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 shadow-2xs"
                        >
                          <p className="text-xs font-medium leading-snug text-[#607080]">
                            {kpi.label}
                          </p>
                          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#0D2942] tabular-nums">
                            {kpi.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Priority Tasks + Employment Status Chart */}
                    <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
                      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 lg:col-span-5 shadow-2xs">
                        <h2 className="text-lg font-bold text-[#0D2942]">{cp.attentionTitle}</h2>
                        <p className="mt-1 text-sm text-[#607080]">{cp.attentionSubtitle}</p>
                        <ul className="mt-4 divide-y divide-slate-100">
                          {[
                            {
                              label: cp.taskPendingCompanies,
                              count: analytics.pending_companies,
                              onClick: () => {
                                setCompanySubTab('pending');
                                selectCedecTab('companies');
                              },
                            },
                            {
                              label: cp.taskOutdatedProfiles,
                              count: analytics.profiles_requiring_updates,
                              onClick: () => {
                                setFilterStatus('Needs Update');
                                selectCedecTab('graduates');
                              },
                            },
                            {
                              label: cp.taskEmployerRequests,
                              count: analytics.open_employer_requests,
                              onClick: () => selectCedecTab('requests'),
                            },
                            {
                              label: cp.taskActiveReferrals,
                              count: analytics.active_referrals,
                              onClick: () => selectCedecTab('referrals'),
                            },
                          ].map((task) => (
                            <li key={task.label} className="py-1.5 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={task.onClick}
                                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#F5F7FA] cursor-pointer"
                              >
                                <span className="text-sm font-medium leading-snug text-[#102536]">
                                  {task.label}
                                </span>
                                <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#0D2942] tabular-nums shrink-0">
                                  {task.count}
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section
                        data-tour="cedec-employment-tracking"
                        className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 lg:col-span-7"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="text-lg font-bold text-[#102536]">
                              {cp.statusSummaryTitle}
                            </h2>
                            <p className="mt-0.5 text-xs text-[#607080]">
                              {interpolate(cp.statusSummarySubtitle, {
                                count: analytics.total_graduates,
                              })}
                            </p>
                          </div>
                          <BarChart3
                            className="h-5 w-5 shrink-0 text-[#008278]"
                            aria-hidden="true"
                          />
                        </div>

                        <div className="mt-5 space-y-3.5">
                          {analytics.status_breakdown.map((row, idx) => {
                            const pct =
                              analytics.total_graduates > 0
                                ? Math.round((row.count / analytics.total_graduates) * 100)
                                : 0;
                            const barColor =
                              idx % 3 === 0
                                ? 'bg-[#0D2942]'
                                : idx % 3 === 1
                                ? 'bg-[#00A99D]'
                                : 'bg-[#FFB703]';
                            return (
                              <div key={row.status} className="space-y-1.5">
                                <div className="flex items-baseline justify-between gap-3 text-xs sm:text-sm">
                                  <span className="min-w-0 font-medium leading-snug text-[#102536]">
                                    {getEmploymentStatusLabel(row.status, locale)}
                                  </span>
                                  <span className="shrink-0 font-mono text-xs font-semibold text-[#607080] tabular-nums">
                                    {row.count} ({pct}%)
                                  </span>
                                </div>
                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className={`h-full rounded-full ${barColor}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </div>

                    {/* Progressive Disclosure for Additional Breakdowns */}
                    <div className="rounded-2xl border border-[#DFE5EB] bg-white">
                      <button
                        type="button"
                        onClick={() => setShowAllMetrics((v) => !v)}
                        aria-expanded={showAllMetrics}
                        className="flex w-full min-h-12 items-center justify-between gap-3 px-4 py-4 text-left text-sm font-semibold text-[#0D2942] hover:bg-[#F5F7FA] rounded-2xl sm:px-6 cursor-pointer"
                      >
                        <span className="leading-snug">
                          {showAllMetrics ? cp.hideDetailsLabel : cp.showDetailsLabel}
                        </span>
                        {showAllMetrics ? (
                          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {showAllMetrics && (
                        <div className="space-y-6 border-t border-slate-100 p-4 sm:p-6">
                          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                            {[
                              { label: cp.kpiInField, value: analytics.employed_in_field },
                              {
                                label: cp.kpiOutsideField,
                                value: analytics.employed_outside_field,
                              },
                              {
                                label: cp.kpiSelfEmployedGig,
                                value: analytics.self_employed_gig,
                              },
                              {
                                label: cp.kpiNeedsUpdate,
                                value: analytics.profiles_requiring_updates,
                              },
                            ].map((kpi) => (
                              <div
                                key={kpi.label}
                                className="rounded-xl border border-[#DFE5EB] bg-[#F5F7FA] p-3.5 sm:p-4"
                              >
                                <p className="text-xs font-medium leading-snug text-[#607080]">
                                  {kpi.label}
                                </p>
                                <p className="mt-1.5 font-mono text-2xl font-bold text-[#102536] tabular-nums">
                                  {kpi.value}
                                </p>
                              </div>
                            ))}
                          </div>

                          <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
                            <section className="rounded-xl border border-[#DFE5EB] bg-white p-4 sm:p-5">
                              <h3 className="text-base font-bold text-[#102536]">
                                {cp.cohortHeading}
                              </h3>
                              <div className="mt-3">
                                <table className="w-full text-left text-xs sm:text-sm">
                                  <thead>
                                    <tr className="border-b border-[#DFE5EB] text-xs text-[#607080]">
                                      <th className="py-2 pr-2 font-semibold">{cp.thYear}</th>
                                      <th className="py-2 px-2 text-right font-semibold">
                                        {cp.thTotal}
                                      </th>
                                      <th className="py-2 px-2 text-right font-semibold">
                                        {cp.thEmployed}
                                      </th>
                                      <th className="py-2 pl-2 text-right font-semibold">
                                        {cp.thSeeking}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 tabular-nums">
                                    {analytics.cohort_breakdown.map((c) => (
                                      <tr key={c.year}>
                                        <td className="py-2.5 pr-2 font-semibold text-[#102536]">
                                          {c.year}
                                        </td>
                                        <td className="py-2.5 px-2 text-right font-mono">
                                          {c.total}
                                        </td>
                                        <td className="py-2.5 px-2 text-right font-mono text-[#16835D]">
                                          {c.employed_or_gig}
                                        </td>
                                        <td className="py-2.5 pl-2 text-right font-mono text-[#0D2942]">
                                          {c.seeking}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </section>

                            <section className="rounded-xl border border-[#DFE5EB] bg-white p-4 sm:p-5">
                              <h3 className="text-base font-bold text-[#102536]">
                                {cp.qualHeading}
                              </h3>
                              <div className="mt-3 space-y-3">
                                {analytics.qualification_breakdown.map((q) => (
                                  <div
                                    key={q.level}
                                    className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2.5 text-sm last:border-none"
                                  >
                                    <span className="font-medium text-[#102536]">
                                      {getQualificationLabel(q.level, locale)}
                                    </span>
                                    <span className="shrink-0 font-mono font-bold text-[#0D2942] tabular-nums">
                                      {q.count}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </section>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: GRADUATE DATABASE */}
                {activeTab === 'graduates' && (
                  <div className="space-y-6">
                    <div data-tour="cedec-graduates-header">
                      <p className="text-sm font-semibold text-[#008278]">{cp.gradDbKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{cp.gradDbTitle}</h1>
                      <p className="mt-1 text-sm text-[#607080]">
                        {cp.gradDbSubtitlePrefix} <strong>{cp.referWord}</strong>{' '}
                        {cp.gradDbSubtitleSuffix}
                      </p>
                    </div>

                    {/* Search & Filters */}
                    <section
                      data-tour="cedec-graduates-filters"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 space-y-4"
                    >
                      <div className="grid gap-3 md:grid-cols-12">
                        <div className="relative md:col-span-5">
                          <Search
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            aria-label={cp.searchAria}
                            value={searchQ}
                            onChange={(e) => setSearchQ(e.target.value)}
                            placeholder={cp.searchPlaceholder}
                            className="min-h-11 w-full rounded-lg border border-[#CBD5E1] pl-10 pr-3.5 py-2 text-base sm:text-sm"
                          />
                        </div>

                        <select
                          aria-label={cp.filterYearAria}
                          value={filterYear}
                          onChange={(e) => setFilterYear(e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm md:col-span-2"
                        >
                          <option value="">{cp.allYears}</option>
                          {[2027, 2026, 2025, 2024, 2023, 2022].map((yr) => (
                            <option key={yr} value={String(yr)}>
                              {interpolate(cp.cohortYear, { year: yr })}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={cp.filterStatusAria}
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm md:col-span-3"
                        >
                          <option value="">{cp.allStatuses}</option>
                          {EMPLOYMENT_STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {getEmploymentStatusLabel(o.value, locale)}
                            </option>
                          ))}
                          <option value="Needs Update">{cp.kpiNeedsUpdate}</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setShowMoreFilters((v) => !v)}
                          aria-expanded={showMoreFilters}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F5F7FA] px-3 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] md:col-span-2 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{cp.moreFiltersBtn}</span>
                        </button>
                      </div>

                      {showMoreFilters && (
                        <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                          <input
                            type="text"
                            aria-label={cp.filterInstAria}
                            value={filterInstitution}
                            onChange={(e) => setFilterInstitution(e.target.value)}
                            placeholder={cp.filterInstPlaceholder}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 py-2 text-base sm:text-sm"
                          />
                          <input
                            type="text"
                            aria-label={cp.filterProgAria}
                            value={filterProgramme}
                            onChange={(e) => setFilterProgramme(e.target.value)}
                            placeholder={cp.filterProgPlaceholder}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 py-2 text-base sm:text-sm"
                          />
                          <select
                            aria-label={cp.filterQualAria}
                            value={filterQualification}
                            onChange={(e) => setFilterQualification(e.target.value)}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                          >
                            <option value="">{cp.allQualifications}</option>
                            <option value="Bachelor Degree">
                              {getQualificationLabel('Bachelor Degree', locale)}
                            </option>
                            <option value="TVET Diploma">
                              {getQualificationLabel('TVET Diploma', locale)}
                            </option>
                            <option value="SKM Certificate">
                              {getQualificationLabel('SKM Certificate', locale)}
                            </option>
                            <option value="Postgraduate (Master / PhD)">
                              {getQualificationLabel('Postgraduate (Master / PhD)', locale)}
                            </option>
                          </select>
                          <input
                            type="text"
                            aria-label={cp.filterSkillAria}
                            value={filterSkill}
                            onChange={(e) => setFilterSkill(e.target.value)}
                            placeholder={cp.filterSkillPlaceholder}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 py-2 text-base sm:text-sm"
                          />
                          <select
                            aria-label={cp.filterLocAria}
                            value={filterLocation}
                            onChange={(e) => setFilterLocation(e.target.value)}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                          >
                            <option value="">{cp.allLocations}</option>
                            {SABAH_LOCATIONS.map((loc) => (
                              <option key={loc} value={loc}>
                                {getLocationLabel(loc, locale)}
                              </option>
                            ))}
                          </select>
                          {desk.data?.enabled && <StageFilters desk={desk} stage={stage} preference={preference} setStage={setStage} setPreference={setPreference}/>}
                          <select
                            aria-label={cp.filterAvailAria}
                            value={filterAvailability}
                            onChange={(e) => setFilterAvailability(e.target.value)}
                            className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                          >
                            <option value="">{cp.anyAvailability}</option>
                            <option value="Immediate">
                              {getAvailabilityLabel('Immediate', locale)}
                            </option>
                            <option value="2 Weeks">
                              {getAvailabilityLabel('2 Weeks', locale)}
                            </option>
                            <option value="1 Month">
                              {getAvailabilityLabel('1 Month', locale)}
                            </option>
                          </select>
                        </div>
                      )}

                      <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                        <p className="font-medium text-[#607080] tabular-nums">
                          {interpolate(cp.showingGraduates, {
                            shown: filteredGraduates.length,
                            total: graduates.length,
                          })}
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                          <div
                            role="group"
                            aria-label={cp.displayViewAria}
                            className="hidden rounded-lg border border-[#CBD5E1] bg-[#F5F7FA] p-0.5 md:inline-flex"
                          >
                            <button
                              type="button"
                              onClick={() => setGradViewMode('table')}
                              aria-pressed={gradViewMode === 'table'}
                              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                                gradViewMode === 'table'
                                  ? 'bg-[#008278] text-white'
                                  : 'text-[#607080] hover:text-[#102536]'
                              }`}
                            >
                              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{cp.viewTable}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setGradViewMode('cards')}
                              aria-pressed={gradViewMode === 'cards'}
                              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                                gradViewMode === 'cards'
                                  ? 'bg-[#008278] text-white'
                                  : 'text-[#607080] hover:text-[#102536]'
                              }`}
                            >
                              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{cp.viewCards}</span>
                            </button>
                          </div>

                          <select
                            aria-label={cp.sortAria}
                            value={sortBy}
                            onChange={(e) =>
                              setSortBy(e.target.value as 'updated' | 'name' | 'completion')
                            }
                            className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base font-medium sm:min-h-10 sm:flex-none sm:text-xs"
                          >
                            <option value="updated">{cp.sortUpdated}</option>
                            <option value="name">{cp.sortName}</option>
                            <option value="completion">{cp.sortCompletion}</option>
                          </select>
                          <button
                            type="button"
                            onClick={clearGraduateFilters}
                            className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-[#0D2942] hover:underline sm:min-h-10 cursor-pointer"
                          >
                            {t.common.clearFilters}
                          </button>
                        </div>
                      </div>
                    </section>

                    {desk.data?.enabled && <BatchReferrals desk={desk} people={filteredGraduates} companies={companies} requests={demands} initial={requestTarget}
                      reload={async()=>{try{const [refs,res]=await Promise.all([api.listReferrals(),api.getAnalytics()]);setReferrals(refs);setAnalytics(res.analytics||null);}catch{setError(cp.loadError);}}}/>}
                    {filteredGraduates.length === 0 ? (
                      <EmptyState
                        title={cp.emptyGradsTitle}
                        description={cp.emptyGradsDesc}
                        actionLabel={t.common.clearFilters}
                        onAction={clearGraduateFilters}
                      />
                    ) : (
                      <>
                        {/* Desktop Spreadsheet Table */}
                        {gradViewMode === 'table' && (
                          <div className="hidden overflow-x-auto rounded-2xl border border-[#DFE5EB] bg-white md:block">
                            <table className="w-full min-w-[760px] text-left text-sm">
                              <thead>
                                <tr className="border-b border-[#DFE5EB] bg-[#F5F7FA] text-xs font-semibold text-[#607080]">
                                  <th className="px-4 py-3">{cp.thGraduate}</th>
                                  <th className="px-4 py-3">{cp.thProgrammeYear}</th>
                                  <th className="px-4 py-3">{cp.thEmploymentStatus}</th>
                                  <th className="px-4 py-3">{cp.thKeySkills}</th>
                                  <th className="px-4 py-3 text-right">{cp.thProfile}</th>
                                  <th className="px-4 py-3 text-right">{cp.thActions}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {filteredGraduates.map((g) => (
                                  <tr key={g.id} className="hover:bg-[#F5F7FA]/70 transition-colors">
                                    <td className="px-4 py-3.5 align-top">
                                      <p className="font-bold text-[#102536]">{g.full_name}</p>
                                      <p className="text-xs text-[#607080]">
                                        {g.institution} ·{' '}
                                        {getQualificationLabel(g.qualification_level, locale)}
                                      </p>
                                    </td>
                                    <td className="px-4 py-3.5 align-top text-[#102536]">
                                      <p className="font-medium">
                                        {g.programme || cp.programmeNotSpecified}
                                      </p>
                                      <p className="text-xs text-[#607080]">
                                        {g.graduation_year
                                          ? interpolate(cp.yearPrefix, {
                                              year: g.graduation_year,
                                            })
                                          : cp.yearTbd}{' '}
                                        ·{' '}
                                        {g.preferred_location
                                          ? getLocationLabel(g.preferred_location, locale)
                                          : cp.anyLocation}
                                      </p>
                                    </td>
                                    <td className="px-4 py-3.5 align-top">
                                      <EmploymentStatusLabel
                                        status={g.employment_status}
                                        locale={locale}
                                      />
                                    </td>
                                    <td className="px-4 py-3.5 align-top max-w-xs text-xs text-[#607080]">
                                      {g.technical_skills.length > 0
                                        ? g.technical_skills.slice(0, 4).join(', ')
                                        : cp.noneListed}
                                    </td>
                                    <td className="px-4 py-3.5 align-top text-right font-mono text-xs font-semibold text-[#008278] tabular-nums">
                                      {g.completion_score}%
                                    </td>
                                    <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                                      <div className="inline-flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedGraduate(g);
                                            setGradDrawerTab('overview');
                                          }}
                                          className="inline-flex min-h-9 items-center rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                                        >
                                          {cp.btnView}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => startReferralForGraduate(g)}
                                          className="inline-flex min-h-9 items-center rounded-lg bg-[#008278] px-3 py-1 text-xs font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                                        >
                                          {cp.btnRefer}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {/* Responsive Graduate Cards */}
                        <div
                          className={`grid gap-3.5 sm:gap-4 ${
                            gradViewMode === 'cards' ? 'md:grid-cols-2' : 'md:hidden'
                          }`}
                        >
                          {filteredGraduates.map((g) => (
                            <article
                              key={g.id}
                              className="flex flex-col justify-between rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 space-y-3.5"
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <h2 className="text-base font-bold text-[#102536]">
                                      {g.full_name}
                                    </h2>
                                    <p className="text-sm text-[#607080]">
                                      {g.programme || cp.programmeNotSpecified} ·{' '}
                                      {g.graduation_year || cp.yearTbd}
                                    </p>
                                    <p className="text-xs text-[#607080]">
                                      {g.institution} ·{' '}
                                      {getQualificationLabel(g.qualification_level, locale)}
                                    </p>
                                  </div>
                                  <span className="font-mono text-xs font-semibold text-[#008278] tabular-nums shrink-0">
                                    {g.completion_score}%
                                  </span>
                                </div>

                                <EmploymentStatusLabel
                                  status={g.employment_status}
                                  locale={locale}
                                />

                                <p className="text-xs leading-relaxed text-[#607080]">
                                  <strong className="text-[#102536]">{cp.skillsLabel}</strong>{' '}
                                  {g.technical_skills.length > 0
                                    ? g.technical_skills.join(' · ')
                                    : cp.noTechSkillsYet}
                                </p>
                                <p className="text-xs text-[#607080]">
                                  {g.preferred_location
                                    ? `${getLocationLabel(g.preferred_location, locale)} · `
                                    : ''}
                                  {interpolate(cp.updatedPrefix, {
                                    date: formatLocalizedDate(g.updated_at, locale),
                                  })}
                                </p>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedGraduate(g);
                                    setGradDrawerTab('overview');
                                  }}
                                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                                >
                                  {cp.btnViewProfile}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startReferralForGraduate(g)}
                                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#008278] px-3 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                                >
                                  {cp.btnRefer}
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 3: VERIFIED COMPANIES */}
                {activeTab === 'companies' && (
                  <div className="space-y-6">
                    <div
                      data-tour="cedec-companies-section"
                      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#008278]">{cp.companiesKicker}</p>
                        <h1 className="mt-1 text-2xl font-bold text-[#102536]">
                          {cp.companiesTitle}
                        </h1>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddCompany((v) => !v)}
                        className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[#008278] bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#BEECE8] cursor-pointer"
                      >
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{cp.addEmployerBtn}</span>
                      </button>
                    </div>

                    <TermHint term={cp.loiTermTitle} explanation={cp.loiTermExplain} />

                    {showAddCompany && (
                      <form
                        onSubmit={handleAddCompany}
                        noValidate
                        className="rounded-2xl border border-[#BEECE8] bg-white p-4 sm:p-6 space-y-4"
                      >
                        <h2 className="text-base font-bold text-[#102536]">
                          {cp.addCompanyTitle}
                        </h2>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <input
                              id="new-comp-name"
                              type="text"
                              required
                              aria-required="true"
                              aria-label={cp.phCompanyName}
                              aria-invalid={Boolean(newCompanyErrors.name) || undefined}
                              aria-describedby={
                                newCompanyErrors.name ? 'new-comp-name-error' : undefined
                              }
                              placeholder={cp.phCompanyName}
                              value={newCompanyForm.name}
                              onChange={(e) => updateNewCompanyField('name', e.target.value)}
                              onBlur={() => handleNewCompanyBlur('name')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.name ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-name-error"
                              message={resolveNewCompanyFieldError('name')}
                            />
                          </div>
                          <div>
                            <input
                              id="new-comp-sector"
                              type="text"
                              required
                              aria-required="true"
                              aria-label={cp.phIndustrySector}
                              aria-invalid={Boolean(newCompanyErrors.industry_sector) || undefined}
                              aria-describedby={
                                newCompanyErrors.industry_sector
                                  ? 'new-comp-sector-error'
                                  : undefined
                              }
                              placeholder={cp.phIndustrySector}
                              value={newCompanyForm.industry_sector}
                              onChange={(e) =>
                                updateNewCompanyField('industry_sector', e.target.value)
                              }
                              onBlur={() => handleNewCompanyBlur('industry_sector')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.industry_sector
                                  ? 'border-[#C24141]'
                                  : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-sector-error"
                              message={resolveNewCompanyFieldError('industry_sector')}
                            />
                          </div>
                          <div>
                            <input
                              id="new-comp-location"
                              type="text"
                              required
                              aria-required="true"
                              aria-label={cp.phCompanyLocation}
                              aria-invalid={Boolean(newCompanyErrors.location) || undefined}
                              aria-describedby={
                                newCompanyErrors.location ? 'new-comp-location-error' : undefined
                              }
                              placeholder={cp.phCompanyLocation}
                              value={newCompanyForm.location}
                              onChange={(e) => updateNewCompanyField('location', e.target.value)}
                              onBlur={() => handleNewCompanyBlur('location')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.location ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-location-error"
                              message={resolveNewCompanyFieldError('location')}
                            />
                          </div>
                          <div>
                            <input
                              id="new-comp-contact"
                              type="text"
                              required
                              aria-required="true"
                              aria-label={cp.phContactPerson}
                              aria-invalid={Boolean(newCompanyErrors.contact_person) || undefined}
                              aria-describedby={
                                newCompanyErrors.contact_person
                                  ? 'new-comp-contact-error'
                                  : undefined
                              }
                              placeholder={cp.phContactPerson}
                              value={newCompanyForm.contact_person}
                              onChange={(e) =>
                                updateNewCompanyField('contact_person', e.target.value)
                              }
                              onBlur={() => handleNewCompanyBlur('contact_person')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.contact_person
                                  ? 'border-[#C24141]'
                                  : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-contact-error"
                              message={resolveNewCompanyFieldError('contact_person')}
                            />
                          </div>
                          <div>
                            <input
                              id="new-comp-email"
                              type="email"
                              required
                              aria-required="true"
                              aria-label={cp.phContactEmail}
                              aria-invalid={Boolean(newCompanyErrors.contact_email) || undefined}
                              aria-describedby={
                                newCompanyErrors.contact_email
                                  ? 'new-comp-email-error'
                                  : undefined
                              }
                              placeholder={cp.phContactEmail}
                              value={newCompanyForm.contact_email}
                              onChange={(e) =>
                                updateNewCompanyField('contact_email', e.target.value)
                              }
                              onBlur={() => handleNewCompanyBlur('contact_email')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.contact_email
                                  ? 'border-[#C24141]'
                                  : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-email-error"
                              message={resolveNewCompanyFieldError('contact_email')}
                            />
                          </div>
                          <div>
                            <input
                              id="new-comp-phone"
                              type="tel"
                              aria-label={cp.phContactPhone}
                              aria-invalid={Boolean(newCompanyErrors.contact_phone) || undefined}
                              aria-describedby={
                                newCompanyErrors.contact_phone
                                  ? 'new-comp-phone-error'
                                  : undefined
                              }
                              placeholder={cp.phContactPhone}
                              value={newCompanyForm.contact_phone}
                              onChange={(e) =>
                                updateNewCompanyField('contact_phone', e.target.value)
                              }
                              onBlur={() => handleNewCompanyBlur('contact_phone')}
                              className={`min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:text-sm ${
                                newCompanyErrors.contact_phone
                                  ? 'border-[#C24141]'
                                  : 'border-[#CBD5E1]'
                              }`}
                            />
                            <InlineFieldError
                              id="new-comp-phone-error"
                              message={resolveNewCompanyFieldError('contact_phone')}
                            />
                          </div>
                        </div>
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                          <button
                            type="button"
                            onClick={closeAddCompanyForm}
                            className="min-h-11 w-full sm:w-auto rounded-lg border border-[#CBD5E1] px-4 py-2 text-sm font-semibold cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="submit"
                            disabled={addingCompany}
                            className="min-h-11 w-full sm:w-auto rounded-lg bg-[#008278] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                          >
                            {cp.savePendingBtn}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Segmented Status Tabs */}
                    <div
                      role="tablist"
                      aria-label={cp.companyTabsAria}
                      className="grid w-full grid-cols-1 gap-1 rounded-xl border border-[#DFE5EB] bg-white p-1 sm:inline-flex sm:w-auto sm:flex-wrap"
                    >
                      {[
                        {
                          id: 'verified' as const,
                          label: interpolate(cp.tabVerified, {
                            count: companies.filter((c) => c.verification_status === 'verified')
                              .length,
                          }),
                        },
                        {
                          id: 'pending' as const,
                          label: interpolate(cp.tabPending, {
                            count: companies.filter((c) => c.verification_status === 'pending')
                              .length,
                          }),
                        },
                        {
                          id: 'revoked' as const,
                          label: interpolate(cp.tabRevoked, {
                            count: companies.filter((c) => c.verification_status === 'revoked')
                              .length,
                          }),
                        },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={companySubTab === tab.id}
                          onClick={() => setCompanySubTab(tab.id)}
                          className={`min-h-11 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                            companySubTab === tab.id
                              ? 'bg-[#008278] text-white'
                              : 'text-[#607080] hover:text-[#102536]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {companiesInSubTab.length === 0 ? (
                      <EmptyState
                        title={interpolate(cp.emptyCompaniesTitle, {
                          category: getCompanyCategoryLabel(companySubTab, locale),
                        })}
                        description={cp.emptyCompaniesDesc}
                      />
                    ) : (
                      <div className="space-y-4">
                        {companiesInSubTab.map((comp) => (
                          <article
                            key={comp.id}
                            className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <h2 className="text-lg font-bold text-[#102536]">{comp.name}</h2>
                                <RelationshipField desk={desk} company={comp}/>
                                <p className="mt-0.5 text-sm text-[#607080]">
                                  {comp.industry_sector} · {comp.location}
                                </p>
                                <div className="mt-2">
                                  <VerificationStatusLabel
                                    status={comp.verification_status}
                                    loiReference={comp.loi_reference}
                                    locale={locale}
                                  />
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openCompanyReview(comp)}
                                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] shrink-0 cursor-pointer"
                              >
                                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span>{cp.reviewCompanyBtn}</span>
                              </button>
                            </div>

                            <div className="grid gap-2.5 border-t border-slate-100 pt-3 text-sm text-[#607080] sm:grid-cols-3">
                              <p className="break-words">
                                <strong className="text-[#102536]">{cp.contactLabel}</strong>{' '}
                                {comp.contact_person} ({comp.contact_email})
                              </p>
                              <p>
                                <strong className="text-[#102536]">{cp.reviewedByLabel}</strong>{' '}
                                {comp.reviewed_by || cp.awaitingReview}
                              </p>
                              <p>
                                <strong className="text-[#102536]">{cp.reviewDateLabel}</strong>{' '}
                                {formatLocalizedDate(comp.reviewed_at, locale)}
                              </p>
                            </div>

                            {comp.verification_status === 'pending' && (
                              <p className="rounded-lg bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                                {cp.pendingBlockedNote}
                              </p>
                            )}
                            {comp.verification_status === 'revoked' && comp.revocation_reason && (
                              <p className="rounded-lg bg-red-50 px-3.5 py-2 text-xs text-[#C24141]">
                                <strong>{cp.revocationReasonLabel}</strong>{' '}
                                {comp.revocation_reason}
                              </p>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: GUIDED REFERRAL WORKFLOW & LOG */}
                {activeTab === 'referrals' && (
                  <div className="space-y-6 sm:space-y-8">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{cp.referralsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">
                        {cp.referralsTitle}
                      </h1>
                    </div>

                    {/* Streamlined 3-Step Referral Form */}
                    <section
                      data-tour="cedec-referrals-workflow"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                        <h2 className="text-lg font-bold text-[#102536]">
                          {interpolate(cp.refStepHeading, {
                            step: refStep,
                            title: refStepTitles[refStep - 1],
                          })}
                        </h2>
                        <span className="text-xs font-medium text-[#607080]">
                          {cp.refOnlyApprovedNote}
                        </span>
                      </div>

                      {refError && (
                        <ErrorAlert
                          message={refError}
                          locale={locale}
                          onDismiss={() => setRefError('')}
                        />
                      )}

                      {refStep === 1 && (
                        <div className="space-y-3">
                          <label
                            htmlFor="ref-grad-select"
                            className="block text-sm font-semibold text-[#102536]"
                          >
                            {cp.refChooseGradLabel}
                          </label>
                          <div>
                            <select
                              id="ref-grad-select"
                              aria-required="true"
                              aria-invalid={Boolean(refFieldErrors.graduate) || undefined}
                              aria-describedby={
                                refFieldErrors.graduate ? 'ref-grad-select-error' : undefined
                              }
                              value={refGradId}
                              onChange={(e) => {
                                setRefGradId(e.target.value);
                                if (e.target.value) {
                                  setRefFieldErrors((prev) => ({ ...prev, graduate: undefined }));
                                }
                              }}
                              className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                                refFieldErrors.graduate ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                              }`}
                            >
                              <option value="">{cp.refSelectGradOption}</option>
                              {graduates.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.full_name} — {g.programme} ({g.graduation_year || cp.tbd}) ·{' '}
                                  {g.employment_status
                                    ? getEmploymentStatusLabel(g.employment_status, locale)
                                    : cp.refUnconfirmed}
                                </option>
                              ))}
                            </select>
                            <InlineFieldError
                              id="ref-grad-select-error"
                              message={refFieldErrors.graduate ? cp.refErrChooseGrad : undefined}
                            />
                          </div>
                        </div>
                      )}

                      {refStep === 2 && (
                        <div className="space-y-5">
                          <div className="space-y-3">
                            <p className="text-sm font-semibold text-[#102536]">
                              {interpolate(cp.refPickCompanyLabel, {
                                name: selectedRefGrad?.full_name || cp.thisGraduate,
                              })}
                            </p>
                            <div>
                              <div
                                id="ref-company-group"
                                role="group"
                                aria-invalid={Boolean(refFieldErrors.company) || undefined}
                                aria-describedby={
                                  refFieldErrors.company ? 'ref-company-error' : undefined
                                }
                                className={`grid gap-3 md:grid-cols-2 ${
                                  refFieldErrors.company
                                    ? 'rounded-xl border border-[#C24141] p-2'
                                    : ''
                                }`}
                              >
                                {companies.map((c) => {
                                  const eligible = canReceiveReferral(c);
                                  const chosen = refCompanyId === c.id;
                                  return (
                                    <button
                                      key={c.id}
                                      type="button"
                                      disabled={!eligible}
                                      onClick={() => {
                                        setRefCompanyId(c.id);
                                        setRefFieldErrors((prev) => ({
                                          ...prev,
                                          company: undefined,
                                        }));
                                      }}
                                      className={`rounded-xl border p-4 text-left transition-colors ${
                                        !eligible
                                          ? 'border-[#DFE5EB] bg-[#F5F7FA] opacity-65 cursor-not-allowed'
                                          : chosen
                                          ? 'border-[#0D2942] bg-[#E6F7F5] cursor-pointer'
                                          : 'border-[#DFE5EB] bg-white hover:border-[#00A99D] cursor-pointer'
                                      }`}
                                    >
                                      <p className="text-sm font-bold text-[#102536]">{c.name}</p>
                                      <p className="mt-0.5 text-xs text-[#607080]">
                                        {c.industry_sector} · {c.location}
                                      </p>
                                      <div className="mt-2">
                                        <VerificationStatusLabel
                                          status={c.verification_status}
                                          loiReference={c.loi_reference}
                                          locale={locale}
                                        />
                                      </div>
                                      {!eligible && (
                                        <p className="mt-1.5 text-xs text-[#C24141]">
                                          {cp.refCompanyLocked}
                                        </p>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              <InlineFieldError
                                id="ref-company-error"
                                message={
                                  refFieldErrors.company ? cp.refErrChooseCompany : undefined
                                }
                              />
                            </div>
                          </div>

                          <div className="space-y-4 border-t border-slate-100 pt-4">
                            <div>
                              <label
                                htmlFor="ref-position"
                                className="block text-sm font-semibold text-[#102536]"
                              >
                                {cp.refRoleLabel} <span className="text-[#C24141]">*</span>
                              </label>
                              <input
                                id="ref-position"
                                type="text"
                                aria-required="true"
                                aria-invalid={Boolean(refFieldErrors.position) || undefined}
                                aria-describedby={
                                  refFieldErrors.position ? 'ref-position-error' : undefined
                                }
                                value={refPosition}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setRefPosition(nextVal);
                                  if (refFieldErrors.position) {
                                    if (nextVal.trim().length < 2) {
                                      setRefFieldErrors((prev) => ({
                                        ...prev,
                                        position: 'required',
                                      }));
                                    } else if (
                                      containsSensitiveIdData({ recommended_position: nextVal })
                                        .blocked
                                    ) {
                                      setRefFieldErrors((prev) => ({
                                        ...prev,
                                        position: 'pdpa_mykad',
                                      }));
                                    } else {
                                      setRefFieldErrors((prev) => ({
                                        ...prev,
                                        position: undefined,
                                      }));
                                    }
                                  }
                                }}
                                onBlur={() => {
                                  if (refPosition.trim().length > 0 && refPosition.trim().length < 2) {
                                    setRefFieldErrors((prev) => ({
                                      ...prev,
                                      position: 'required',
                                    }));
                                  } else if (
                                    containsSensitiveIdData({ recommended_position: refPosition })
                                      .blocked
                                  ) {
                                    setRefFieldErrors((prev) => ({
                                      ...prev,
                                      position: 'pdpa_mykad',
                                    }));
                                  }
                                }}
                                placeholder={cp.refRolePlaceholder}
                                className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base ${
                                  refFieldErrors.position ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                                }`}
                              />
                              <InlineFieldError
                                id="ref-position-error"
                                message={
                                  refFieldErrors.position === 'required'
                                    ? cp.refErrEnterRole
                                    : refFieldErrors.position === 'pdpa_mykad'
                                    ? wz.errMyKad
                                    : undefined
                                }
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="ref-notes"
                                className="block text-sm font-semibold text-[#102536]"
                              >
                                {cp.refNotesLabel}
                              </label>
                              <textarea
                                id="ref-notes"
                                rows={2}
                                aria-invalid={Boolean(refFieldErrors.notes) || undefined}
                                aria-describedby={
                                  refFieldErrors.notes ? 'ref-notes-error' : undefined
                                }
                                value={refNotes}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setRefNotes(nextVal);
                                  if (refFieldErrors.notes) {
                                    setRefFieldErrors((prev) => ({
                                      ...prev,
                                      notes: containsSensitiveIdData({ cedec_notes: nextVal })
                                        .blocked
                                        ? 'pdpa_mykad'
                                        : undefined,
                                    }));
                                  }
                                }}
                                placeholder={cp.refNotesPlaceholder}
                                className={`mt-1.5 w-full rounded-lg border px-3.5 py-2 text-base ${
                                  refFieldErrors.notes ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                                }`}
                              />
                              <InlineFieldError
                                id="ref-notes-error"
                                message={refFieldErrors.notes ? wz.errMyKad : undefined}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {refStep === 3 && (
                        <div className="space-y-3 rounded-xl border border-[#008278]/30 bg-[#E6F7F5] p-5 text-sm">
                          <p className="font-bold text-[#0D2942]">{cp.refReviewHeading}</p>
                          <p className="text-[#102536]">
                            <strong>{cp.refReviewGrad}</strong> {selectedRefGrad?.full_name} (
                            {selectedRefGrad?.programme})
                          </p>
                          <p className="text-[#102536]">
                            <strong>{cp.refReviewCompany}</strong> {selectedRefComp?.name} (LOI:{' '}
                            {selectedRefComp?.loi_reference})
                          </p>
                          <p className="text-[#102536]">
                            <strong>{cp.refReviewRole}</strong> {refPosition}
                          </p>
                          {refNotes.trim() && (
                            <p className="text-[#607080]">
                              <strong>{cp.refReviewNotes}</strong> {refNotes.trim()}
                            </p>
                          )}
                          <p className="pt-1 text-xs text-[#008278]">
                            {interpolate(cp.refReviewDisclaimer, {
                              company: selectedRefComp?.name || '',
                            })}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          type="button"
                          disabled={refStep === 1}
                          onClick={() => {
                            setRefError('');
                            setRefFieldErrors({});
                            setRefStep((s) => Math.max(1, s - 1));
                          }}
                          className="min-h-11 w-full sm:w-auto rounded-lg border border-[#CBD5E1] px-4 py-2 text-sm font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          {wz.previousBtn}
                        </button>

                        {refStep < 3 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRefError('');
                              if (refStep === 1 && !refGradId) {
                                setRefFieldErrors({ graduate: true });
                                focusFieldById('ref-grad-select');
                                return;
                              }
                              if (refStep === 2) {
                                const step2Errs: {
                                  company?: boolean;
                                  position?: 'required' | 'pdpa_mykad';
                                  notes?: 'pdpa_mykad';
                                } = {};
                                if (!refCompanyId) {
                                  step2Errs.company = true;
                                }
                                if (refPosition.trim().length < 2) {
                                  step2Errs.position = 'required';
                                } else if (
                                  containsSensitiveIdData({ recommended_position: refPosition })
                                    .blocked
                                ) {
                                  step2Errs.position = 'pdpa_mykad';
                                }
                                if (containsSensitiveIdData({ cedec_notes: refNotes }).blocked) {
                                  step2Errs.notes = 'pdpa_mykad';
                                }
                                if (step2Errs.company || step2Errs.position || step2Errs.notes) {
                                  setRefFieldErrors(step2Errs);
                                  focusFieldById(
                                    step2Errs.company
                                      ? 'ref-company-group'
                                      : step2Errs.position
                                      ? 'ref-position'
                                      : 'ref-notes'
                                  );
                                  return;
                                }
                              }
                              setRefFieldErrors({});
                              setRefStep((s) => s + 1);
                            }}
                            className="min-h-11 w-full sm:w-auto rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                          >
                            {wz.continueBtn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={refSending}
                            onClick={handleCreateReferral}
                            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                          >
                            {refSending && (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            )}
                            <span>{refSending ? cp.refSending : cp.refSendBtn}</span>
                          </button>
                        )}
                      </div>
                    </section>

                    {/* Traceable Referral Log */}
                    <section className="space-y-4">
                      <div>
                        <h2 className="text-lg font-bold text-[#102536]">
                          {interpolate(cp.refHistoryTitle, { count: referrals.length })}
                        </h2>
                        <p className="text-xs text-[#607080]">{cp.refHistoryHint}</p>
                      </div>
                      {referrals.length === 0 ? (
                        <EmptyState title={cp.refEmptyTitle} description={cp.refEmptyDesc} />
                      ) : (
                        <div className="space-y-4">
                          {referrals.map((r) => (
                            <article
                              key={r.id}
                              className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-5 space-y-4"
                            >
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0">
                                  <h3 className="text-base font-bold text-[#102536]">
                                    {r.graduate_name} → {r.company_name}
                                  </h3>
                                  <p className="text-sm text-[#607080]">
                                    {r.recommended_position} ·{' '}
                                    {interpolate(cp.refReferredDate, {
                                      date: formatLocalizedDate(r.referred_at, locale),
                                    })}
                                  </p>
                                </div>
                                <select
                                  aria-label={interpolate(cp.refStatusAria, {
                                    name: r.graduate_name,
                                  })}
                                  value={r.status}
                                  onChange={(e) =>
                                    handleUpdateReferralStatus(
                                      r.id,
                                      e.target.value as ReferralStatus
                                    )
                                  }
                                  className="min-h-11 w-full sm:w-auto rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm font-semibold text-[#0D2942]"
                                >
                                  {ALL_REFERRAL_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {getReferralStatusLabel(st, locale)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <details className="hire hire-detail"><summary>{desk.l('Referral details','Butiran rujukan')} · {desk.date(r.updated_at)}</summary>
                                <p>{r.referred_by} · {r.cedec_notes}</p><p>{r.employer_notes}</p></details>
                              <ReferralTimeline status={r.status} locale={locale} />
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 5: EMPLOYER REQUESTS */}
                {activeTab === 'requests' && (
                  <div data-tour="cedec-requests-section" className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{cp.requestsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{cp.requestsTitle}</h1>
                      <p className="mt-1 text-sm text-[#607080]">{cp.requestsSubtitle}</p>
                    </div>

                    {demands.length === 0 ? (
                      <EmptyState
                        title={cp.requestsEmptyTitle}
                        description={cp.requestsEmptyDesc}
                      />
                    ) : (
                      <div className="space-y-4">
                        {demands.map((d) => (
                          <article
                            key={d.id}
                            className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <h2 className="text-lg font-bold text-[#102536]">
                                  {d.job_title} ({d.headcount}{' '}
                                  {d.headcount === 1 ? cp.candidateSingular : cp.candidatePlural})
                                </h2>
                                <p className="mt-0.5 text-sm font-medium text-[#008278]">
                                  {d.company_name} ·{' '}
                                  {interpolate(cp.intakeDateLabel, {
                                    date: d.expected_intake_date,
                                  })}
                                </p>
                              </div>
                              <select
                                aria-label={interpolate(cp.demandStatusAria, {
                                  title: d.job_title,
                                })}
                                value={d.status}
                                onChange={(e) =>
                                  handleUpdateDemandStatus(d.id, e.target.value as DemandStatus)
                                }
                                className="min-h-11 w-full sm:w-auto rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm font-semibold text-[#0D2942]"
                              >
                                <option value="Submitted">
                                  {getDemandStatusLabel('Submitted', locale)}
                                </option>
                                <option value="Under Review">
                                  {getDemandStatusLabel('Under Review', locale)}
                                </option>
                                <option value="Matching In Progress">
                                  {getDemandStatusLabel('Matching In Progress', locale)}
                                </option>
                                <option value="Fulfilled">
                                  {getDemandStatusLabel('Fulfilled', locale)}
                                </option>
                              </select>
                            </div>

                            <div className="grid gap-2 text-sm text-[#607080] sm:grid-cols-2">
                              <p>
                                <strong className="text-[#102536]">{cp.qualificationLabel}</strong>{' '}
                                {getQualificationLabel(d.required_qualification, locale)}
                              </p>
                              <p>
                                <strong className="text-[#102536]">{cp.skillsLabel}</strong>{' '}
                                {d.technical_skills.join(' · ') || cp.noneListed}
                              </p>
                              {d.salary_range && (
                                <p>
                                  <strong className="text-[#102536]">{cp.salaryRangeLabel}</strong>{' '}
                                  {d.salary_range}
                                </p>
                              )}
                              {d.language_requirements && (
                                <p>
                                  <strong className="text-[#102536]">{cp.languagesLabel}</strong>{' '}
                                  {d.language_requirements}
                                </p>
                              )}
                            </div>

                            <RequestDetail d={d} desk={desk}/>
                            {desk.data?.enabled && <div className="text-sm text-[#486174]">
                              {desk.l('Referred for this request','Dirujuk untuk permintaan ini')} · {referrals.filter(r=>r.demand_id===d.id).length}
                            </div>}
                            {d.additional_notes && (
                              <p className="text-sm text-[#607080]">{d.additional_notes}</p>
                            )}

                            <div className="pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => {
                                  clearGraduateFilters();setTarget(d.id);
                                  setShowMoreFilters(true);
                                  selectCedecTab('graduates');
                                }}
                                className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0D2942] hover:underline cursor-pointer"
                              >
                                {cp.searchMatchingGradsBtn}
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 6: REPORTS & CSV EXPORT */}
                {activeTab === 'reports' && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{cp.reportsKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{cp.reportsTitle}</h1>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#607080]">
                        {cp.reportsSubtitle}
                      </p>
                    </div>
                    <Summary desk={desk}/>

                    <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-5">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <select
                          aria-label={cp.filterYearAria}
                          value={reportYear}
                          onChange={(e) => setReportYear(e.target.value)}
                          className="min-h-11 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                        >
                          <option value="">{cp.allCohorts}</option>
                          {[2027, 2026, 2025, 2024, 2023, 2022].map((yr) => (
                            <option key={yr} value={String(yr)}>
                              {interpolate(cp.cohortYear, { year: yr })}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          aria-label={cp.filterProgAria}
                          value={reportProgramme}
                          onChange={(e) => setReportProgramme(e.target.value)}
                          placeholder={cp.filterProgExportPlaceholder}
                          className="min-h-11 w-full min-w-0 rounded-lg border border-[#CBD5E1] px-3 py-2 text-base sm:text-sm"
                        />
                        <select
                          aria-label={cp.filterQualAria}
                          value={reportQual}
                          onChange={(e) => setReportQual(e.target.value)}
                          className="min-h-11 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                        >
                          <option value="">{cp.allQualifications}</option>
                          <option value="Bachelor Degree">
                            {getQualificationLabel('Bachelor Degree', locale)}
                          </option>
                          <option value="TVET Diploma">
                            {getQualificationLabel('TVET Diploma', locale)}
                          </option>
                          <option value="SKM Certificate">
                            {getQualificationLabel('SKM Certificate', locale)}
                          </option>
                          <option value="Postgraduate (Master / PhD)">
                            {getQualificationLabel('Postgraduate (Master / PhD)', locale)}
                          </option>
                        </select>
                        <select
                          aria-label={cp.filterStatusAria}
                          value={reportStatus}
                          onChange={(e) => setReportStatus(e.target.value)}
                          className="min-h-11 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-base sm:text-sm"
                        >
                          <option value="">{cp.allStatuses}</option>
                          {EMPLOYMENT_STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {getEmploymentStatusLabel(o.value, locale)}
                            </option>
                          ))}
                        </select>
                        {desk.data?.enabled && <StageFilters desk={desk} stage={reportStage} setStage={setReportStage} preference={reportPreference} setPreference={setReportPreference}/>}
                      </div>

                      <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-[#607080] tabular-nums">
                          {interpolate(cp.exportReadyCount, {
                            count: filteredReportGraduates.length,
                          })}
                        </p>
                        <button
                          type="button"
                          disabled={exportingCsv}
                          onClick={handleExportCsv}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{exportingCsv ? cp.preparingCsv : cp.downloadCsvBtn}</span>
                        </button>
                      </div>

                      {/* Mobile Card Preview (< md) */}
                      <div className="space-y-3 border-t border-slate-100 pt-4 md:hidden">
                        {filteredReportGraduates.map((g) => (
                          <div
                            key={g.id}
                            className="rounded-xl border border-[#DFE5EB] bg-[#F5F7FA] p-3.5 text-sm space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-bold text-[#102536]">{g.full_name}</p>
                              <span className="shrink-0 font-mono text-xs font-semibold text-[#008278] tabular-nums">
                                {g.graduation_year || '—'}
                              </span>
                            </div>
                            <p className="text-xs text-[#607080]">
                              {g.programme} · {getQualificationLabel(g.qualification_level, locale)}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                              <span className="font-medium text-[#102536]">
                                {g.employment_status
                                  ? getEmploymentStatusLabel(g.employment_status, locale)
                                  : cp.refUnconfirmed}
                              </span>
                              <span className="text-[#607080]">
                                {interpolate(cp.updatedPrefix, {
                                  date: formatLocalizedDate(
                                    g.employment_status_updated_at,
                                    locale
                                  ),
                                })}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table Preview (md+) */}
                      <div className="hidden overflow-x-auto border-t border-slate-100 pt-4 md:block">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#DFE5EB] text-xs text-[#607080]">
                              <th className="py-2 pr-3 font-semibold">{cp.thGraduate}</th>
                              <th className="py-2 pr-3 font-semibold">{cp.thCohort}</th>
                              <th className="py-2 pr-3 font-semibold">{cp.thProgramme}</th>
                              <th className="py-2 pr-3 font-semibold">{cp.thQualification}</th>
                              <th className="py-2 pr-3 font-semibold">{cp.thEmploymentStatus}</th>
                              <th className="py-2 font-semibold">{cp.thStatusUpdated}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 tabular-nums">
                            {filteredReportGraduates.map((g) => (
                              <tr key={g.id}>
                                <td className="py-2.5 pr-3 font-medium text-[#102536]">
                                  {g.full_name}
                                </td>
                                <td className="py-2.5 pr-3 font-mono">
                                  {g.graduation_year || '—'}
                                </td>
                                <td className="py-2.5 pr-3 text-[#607080]">{g.programme}</td>
                                <td className="py-2.5 pr-3 text-[#607080]">
                                  {getQualificationLabel(g.qualification_level, locale)}
                                </td>
                                <td className="py-2.5 pr-3">
                                  {g.employment_status
                                    ? getEmploymentStatusLabel(g.employment_status, locale)
                                    : cp.refUnconfirmed}
                                </td>
                                <td className="py-2.5 text-[#607080]">
                                  {formatLocalizedDate(g.employment_status_updated_at, locale)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 7: HELP & SETTINGS */}
                {activeTab === 'help' && (
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm font-semibold text-[#008278]">{cp.helpKicker}</p>
                      <h1 className="mt-1 text-2xl font-bold text-[#102536]">{cp.helpTitle}</h1>
                    </div>
                    <div
                      data-tour="cedec-help-replay"
                      className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4"
                    >
                      <p className="text-sm text-[#607080]">{cp.helpLanguageNote}</p>
                      <div className="border-t border-slate-100 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-[#607080]">{cp.helpTourBody}</p>
                        <button
                          type="button"
                          onClick={onOpenTour}
                          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[#008278]/40 bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] cursor-pointer"
                        >
                          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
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
            placement="career_centre_portal"
            maxWidthClass="max-w-6xl"
          />
        </div>
      </div>

      {/* Accessible 5-Tab Mobile Bottom Nav (+ More Sheet for Requests, Reports, Settings) */}
      <nav
        aria-label={cp.mobileNavAria}
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#DFE5EB] bg-white/95 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-5">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectCedecTab(item.id)}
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
                  {item.id === 'companies' && item.count !== undefined && item.count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {item.count}
                    </span>
                  )}
                </span>
                <span className="leading-none">{item.mobileLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-expanded={mobileMoreOpen}
            className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
              isOverflowTabActive || mobileMoreOpen ? 'text-[#0D2942]' : 'text-[#607080]'
            }`}
          >
            {isOverflowTabActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[#008278]"
              />
            )}
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span className="leading-none">{t.cedecNav.moreShort}</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Options Sheet */}
      {mobileMoreOpen && (
        <div
          className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-end bg-black/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={cp.mobileMoreAria}
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="sahara-sheet-panel w-full max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#DFE5EB] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#008278]">{cp.portalLabel}</p>
                <p className="text-sm font-bold text-[#102536]">{user.full_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label={t.sharedUi.closeDialogAria}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {mobileOverflowTabs.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectCedecTab(item.id)}
                    className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#E6F7F5] text-[#0D2942]'
                        : 'text-[#102536] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="font-mono text-xs font-bold text-[#0D2942] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#DFE5EB] pt-3 space-y-2.5">
              <StorageStatusNote
                isDemoMode={isDemoSession}
                storageLabel={health.storage_label}
                locale={locale}
              />
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onOpenTour();
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] cursor-pointer"
              >
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.common.replayTour}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onLogout();
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-[#DFE5EB] px-4 py-2 text-sm font-semibold text-[#C24141] cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.common.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Graduate Detail Drawer (5 Organised Tabs) */}
      {selectedGraduate && (
        <div
          className="sahara-dialog-backdrop fixed inset-0 z-50 flex justify-end bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="grad-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedGraduate(null);
          }}
        >
          <div className="sahara-drawer-panel flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#DFE5EB] p-4 sm:p-6">
              <div className="min-w-0">
                <h2 id="grad-drawer-title" className="text-lg sm:text-xl font-bold text-[#102536]">
                  {selectedGraduate.full_name}
                </h2>
                <p className="mt-0.5 text-sm text-[#607080]">
                  {selectedGraduate.programme} ·{' '}
                  {interpolate(cp.cohortYear, {
                    year: selectedGraduate.graduation_year || cp.tbd,
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGraduate(null)}
                aria-label={cp.drawerCloseAria}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-b border-[#DFE5EB] px-4 py-2.5">
              {[
                { id: 'overview' as const, label: cp.drawerTabOverview },
                { id: 'education' as const, label: cp.drawerTabEducation },
                { id: 'skills' as const, label: cp.drawerTabSkills },
                { id: 'status' as const, label: cp.drawerTabStatus },
                { id: 'referrals' as const, label: cp.drawerTabReferrals },
              ].map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setGradDrawerTab(tb.id)}
                  className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    gradDrawerTab === tb.id
                      ? 'bg-[#E6F7F5] text-[#0D2942]'
                      : 'text-[#607080] hover:bg-[#F5F7FA]'
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
              {gradDrawerTab === 'overview' && (
                <>
                  <p className="break-words">
                    <strong>{cp.drawerEmail}</strong> {selectedGraduate.email}
                  </p>
                  <p>
                    <strong>{cp.drawerPhone}</strong>{' '}
                    {selectedGraduate.phone || cp.drawerNotProvided}
                  </p>
                  <p>
                    <strong>{cp.drawerPrefLoc}</strong>{' '}
                    {selectedGraduate.preferred_location
                      ? getLocationLabel(selectedGraduate.preferred_location, locale)
                      : wz.summaryNotSet}
                  </p>
                  <p>
                    <strong>{cp.drawerAvail}</strong>{' '}
                    {selectedGraduate.availability
                      ? getAvailabilityLabel(selectedGraduate.availability, locale)
                      : wz.summaryNotSet}
                  </p>
                  <p>
                    <strong>{cp.drawerConsent}</strong>{' '}
                    {selectedGraduate.employer_preview_consent ? cp.drawerOptedIn : cp.drawerOff}
                  </p>
                  {selectedGraduate.career_summary && (
                    <p className="rounded-xl bg-[#F5F7FA] p-4 leading-relaxed text-[#607080]">
                      {selectedGraduate.career_summary}
                    </p>
                  )}
                </>
              )}

              {gradDrawerTab === 'education' && (
                <>
                  <p>
                    <strong>{cp.drawerInst}</strong> {selectedGraduate.institution}
                  </p>
                  <p>
                    <strong>{cp.drawerFaculty}</strong>{' '}
                    {selectedGraduate.faculty || cp.drawerNotProvided}
                  </p>
                  <p>
                    <strong>{cp.qualificationLabel}</strong>{' '}
                    {getQualificationLabel(selectedGraduate.qualification_level, locale)}
                  </p>
                  <p>
                    <strong>{cp.thProgramme}:</strong> {selectedGraduate.programme}
                  </p>
                  <p>
                    <strong>{cp.drawerTranscript}</strong>{' '}
                    {selectedGraduate.transcript_status
                      ? getTranscriptStatusLabel(selectedGraduate.transcript_status, locale)
                      : cp.drawerNotProvided}
                  </p>
                </>
              )}

              {gradDrawerTab === 'skills' && (
                <>
                  <p>
                    <strong>{gp.resumeTechnicalLabel}</strong>{' '}
                    {selectedGraduate.technical_skills.join(', ') || cp.noneListed}
                  </p>
                  <p>
                    <strong>{gp.resumePracticalLabel}</strong>{' '}
                    {selectedGraduate.practical_skills.join(', ') || cp.noneListed}
                  </p>
                  <p>
                    <strong>{gp.resumeSoftLabel}</strong>{' '}
                    {selectedGraduate.soft_skills.join(', ') || cp.noneListed}
                  </p>
                  <div className="border-t border-slate-100 pt-3">
                    <p className="font-semibold text-[#102536]">{cp.drawerFypTitle}</p>
                    <p className="mt-1 text-[#607080]">
                      {selectedGraduate.fyp_not_applicable
                        ? wz.summaryMarkedNa
                        : selectedGraduate.fyp_title || cp.drawerNotProvided}
                    </p>
                    {selectedGraduate.fyp_summary && (
                      <p className="mt-1 text-xs text-[#607080]">{selectedGraduate.fyp_summary}</p>
                    )}
                  </div>
                  <div className="border-t border-slate-100 pt-3">
                    <p className="font-semibold text-[#102536]">{cp.drawerInternshipTitle}</p>
                    <p className="mt-1 text-[#607080]">
                      {selectedGraduate.internship_not_applicable
                        ? wz.summaryMarkedNa
                        : selectedGraduate.internship_org || cp.drawerNotProvided}
                    </p>
                    {selectedGraduate.internship_summary && (
                      <p className="mt-1 text-xs text-[#607080]">
                        {selectedGraduate.internship_summary}
                      </p>
                    )}
                  </div>
                </>
              )}

              {gradDrawerTab === 'status' && (
                <>
                  <EmploymentStatusLabel
                    status={selectedGraduate.employment_status}
                    locale={locale}
                  />
                  <p className="text-[#607080]">
                    {interpolate(cp.drawerLastConfirmed, {
                      date: formatLocalizedDate(
                        selectedGraduate.employment_status_updated_at,
                        locale
                      ),
                    })}
                  </p>
                  <p>
                    <strong>{cp.drawerPrefField}</strong>{' '}
                    {selectedGraduate.preferred_field || wz.summaryNotSet}
                  </p>
                  <p>
                    <strong>{cp.drawerExpectedSalary}</strong>{' '}
                    {selectedGraduate.expected_salary_rm
                      ? `RM ${selectedGraduate.expected_salary_rm}`
                      : cp.drawerNotDisclosed}
                  </p>
                </>
              )}

              {gradDrawerTab === 'referrals' && (
                <div className="space-y-3">
                  {referrals.filter((r) => r.graduate_id === selectedGraduate.id).length === 0 ? (
                    <p className="text-[#607080]">{cp.drawerNoReferrals}</p>
                  ) : (
                    referrals
                      .filter((r) => r.graduate_id === selectedGraduate.id)
                      .map((r) => (
                        <div key={r.id} className="rounded-xl border border-[#DFE5EB] p-4 space-y-2">
                          <p className="font-bold text-[#102536]">{r.recommended_position}</p>
                          <p className="text-xs text-[#607080]">
                            {r.company_name} ·{' '}
                            {interpolate(t.employerPortal.statusPrefix, {
                              status: getReferralStatusLabel(r.status, locale),
                            })}
                          </p>
                        </div>
                      ))
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-[#DFE5EB] p-4 sm:flex sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={() => setSelectedGraduate(null)}
                className="min-h-11 rounded-lg border border-[#CBD5E1] px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                {cp.drawerCloseBtn}
              </button>
              <button
                type="button"
                onClick={() => startReferralForGraduate(selectedGraduate)}
                className="min-h-11 rounded-lg bg-[#008278] px-5 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                {cp.drawerReferBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guided Company Verification Modal */}
      {reviewingCompany && (
        <div
          className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-company-title"
        >
          <div className="sahara-dialog-panel max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#008278]">{cp.modalChecklistKicker}</p>
                <h2
                  id="review-company-title"
                  className="mt-0.5 text-lg sm:text-xl font-bold text-[#102536]"
                >
                  {interpolate(cp.modalReviewTitle, { company: reviewingCompany.name })}
                </h2>
                <p className="mt-1 text-xs text-[#607080]">{cp.modalReviewSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingCompany(null)}
                aria-label={cp.modalCloseAria}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {reviewError && (
              <ErrorAlert
                message={reviewError}
                locale={locale}
                onDismiss={() => setReviewError('')}
              />
            )}

            <div className="rounded-xl bg-[#F5F7FA] p-4 text-sm space-y-1">
              <p>
                <strong>{cp.modalStep1Label}</strong> {reviewingCompany.industry_sector} ·{' '}
                {reviewingCompany.location}
              </p>
              <p className="break-words">
                <strong>{cp.contactLabel}</strong> {reviewingCompany.contact_person} (
                {reviewingCompany.contact_email})
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer ${
                    reviewFieldErrors.background_checked ? 'border-[#C24141]' : 'border-[#DFE5EB]'
                  }`}
                >
                  <input
                    id="rev-bg-check"
                    type="checkbox"
                    aria-required="true"
                    aria-invalid={Boolean(reviewFieldErrors.background_checked) || undefined}
                    aria-describedby={
                      reviewFieldErrors.background_checked ? 'rev-bg-check-error' : undefined
                    }
                    checked={reviewForm.background_checked}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setReviewForm((p) => ({ ...p, background_checked: checked }));
                      if (checked) clearReviewFieldError('background_checked');
                    }}
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] text-[#0D2942]"
                  />
                  <span className="text-sm text-[#102536]">
                    <strong>{cp.modalStep2Title}</strong> {cp.modalStep2Body}
                  </span>
                </label>
                <InlineFieldError
                  id="rev-bg-check-error"
                  message={resolveReviewFieldError('background_checked')}
                />
              </div>

              <div>
                <label htmlFor="rev-loi" className="block text-sm font-semibold text-[#102536]">
                  {cp.modalStep3Label} <span className="text-[#C24141]">*</span>
                </label>
                <input
                  id="rev-loi"
                  type="text"
                  aria-required="true"
                  aria-invalid={Boolean(reviewFieldErrors.loi_reference) || undefined}
                  aria-describedby={
                    reviewFieldErrors.loi_reference ? 'rev-loi-error' : 'rev-loi-hint'
                  }
                  value={reviewForm.loi_reference}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setReviewForm((p) => ({ ...p, loi_reference: nextVal }));
                    if (reviewFieldErrors.loi_reference) {
                      const recheck = validateCompanyVerificationFields({
                        ...reviewForm,
                        loi_reference: nextVal,
                      });
                      const errMsg =
                        recheck.fieldErrors.loi_reference ||
                        (containsSensitiveIdData({ loi_reference: nextVal }).blocked
                          ? 'pdpa_mykad'
                          : undefined);
                      setReviewFieldErrors((prev) => {
                        const updated = { ...prev };
                        if (errMsg) updated.loi_reference = errMsg;
                        else delete updated.loi_reference;
                        return updated;
                      });
                    }
                  }}
                  placeholder={cp.modalLoiPlaceholder}
                  className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base sm:text-sm ${
                    reviewFieldErrors.loi_reference ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                  }`}
                />
                {reviewFieldErrors.loi_reference ? (
                  <InlineFieldError
                    id="rev-loi-error"
                    message={resolveReviewFieldError('loi_reference')}
                  />
                ) : (
                  <p id="rev-loi-hint" className="mt-1 text-xs text-[#607080]">
                    {cp.modalLoiHint}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="rev-officer" className="block text-sm font-semibold text-[#102536]">
                  {cp.modalOfficerLabel} <span className="text-[#C24141]">*</span>
                </label>
                <input
                  id="rev-officer"
                  type="text"
                  aria-required="true"
                  aria-invalid={Boolean(reviewFieldErrors.reviewed_by) || undefined}
                  aria-describedby={
                    reviewFieldErrors.reviewed_by ? 'rev-officer-error' : undefined
                  }
                  value={reviewForm.reviewed_by}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setReviewForm((p) => ({ ...p, reviewed_by: nextVal }));
                    if (reviewFieldErrors.reviewed_by) {
                      const recheck = validateCompanyVerificationFields({
                        ...reviewForm,
                        reviewed_by: nextVal,
                      });
                      const errMsg =
                        recheck.fieldErrors.reviewed_by ||
                        (containsSensitiveIdData({ reviewed_by: nextVal }).blocked
                          ? 'pdpa_mykad'
                          : undefined);
                      setReviewFieldErrors((prev) => {
                        const updated = { ...prev };
                        if (errMsg) updated.reviewed_by = errMsg;
                        else delete updated.reviewed_by;
                        return updated;
                      });
                    }
                  }}
                  className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2 text-base sm:text-sm ${
                    reviewFieldErrors.reviewed_by ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                  }`}
                />
                <InlineFieldError
                  id="rev-officer-error"
                  message={resolveReviewFieldError('reviewed_by')}
                />
              </div>

              <div>
                <label htmlFor="rev-notes" className="block text-sm font-semibold text-[#102536]">
                  {cp.modalStep4Label} <span className="text-[#C24141]">*</span>
                </label>
                <textarea
                  id="rev-notes"
                  rows={2}
                  aria-required="true"
                  aria-invalid={Boolean(reviewFieldErrors.safety_scope_notes) || undefined}
                  aria-describedby={
                    reviewFieldErrors.safety_scope_notes ? 'rev-notes-error' : undefined
                  }
                  value={reviewForm.safety_scope_notes}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setReviewForm((p) => ({ ...p, safety_scope_notes: nextVal }));
                    if (reviewFieldErrors.safety_scope_notes) {
                      const recheck = validateCompanyVerificationFields({
                        ...reviewForm,
                        safety_scope_notes: nextVal,
                      });
                      const errMsg =
                        recheck.fieldErrors.safety_scope_notes ||
                        (containsSensitiveIdData({ safety_scope_notes: nextVal }).blocked
                          ? 'pdpa_mykad'
                          : undefined);
                      setReviewFieldErrors((prev) => {
                        const updated = { ...prev };
                        if (errMsg) updated.safety_scope_notes = errMsg;
                        else delete updated.safety_scope_notes;
                        return updated;
                      });
                    }
                  }}
                  placeholder={cp.modalNotesPlaceholder}
                  className={`mt-1.5 w-full rounded-lg border px-3.5 py-2 text-base sm:text-sm ${
                    reviewFieldErrors.safety_scope_notes ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                  }`}
                />
                <InlineFieldError
                  id="rev-notes-error"
                  message={resolveReviewFieldError('safety_scope_notes')}
                />
              </div>

              <div className="border-t border-[#DFE5EB] pt-4">
                <button
                  type="button"
                  onClick={() => setShowRevokeSection((v) => !v)}
                  aria-expanded={showRevokeSection}
                  className="flex min-h-10 w-full items-center justify-between text-left text-xs font-semibold text-[#C24141] hover:underline cursor-pointer"
                >
                  <span>{cp.modalRevokeToggle}</span>
                  {showRevokeSection ? (
                    <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {showRevokeSection && (
                  <div className="mt-3 space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-3.5">
                    <div>
                      <label
                        htmlFor="rev-revoke-reason"
                        className="block text-sm font-semibold text-[#102536]"
                      >
                        {cp.modalRevokeReasonLabel} <span className="text-[#C24141]">*</span>
                      </label>
                      <input
                        id="rev-revoke-reason"
                        type="text"
                        aria-required="true"
                        aria-invalid={Boolean(reviewFieldErrors.revocation_reason) || undefined}
                        aria-describedby={
                          reviewFieldErrors.revocation_reason
                            ? 'rev-revoke-reason-error'
                            : undefined
                        }
                        value={reviewForm.revocation_reason}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setReviewForm((p) => ({ ...p, revocation_reason: nextVal }));
                          if (reviewFieldErrors.revocation_reason) {
                            if (nextVal.trim().length < 6) {
                              setReviewFieldErrors((prev) => ({
                                ...prev,
                                revocation_reason: 'revoke_reason',
                              }));
                            } else if (
                              containsSensitiveIdData({ revocation_reason: nextVal }).blocked
                            ) {
                              setReviewFieldErrors((prev) => ({
                                ...prev,
                                revocation_reason: 'pdpa_mykad',
                              }));
                            } else {
                              clearReviewFieldError('revocation_reason');
                            }
                          }
                        }}
                        placeholder={cp.modalRevokePlaceholder}
                        className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base sm:text-sm ${
                          reviewFieldErrors.revocation_reason
                            ? 'border-[#C24141]'
                            : 'border-[#CBD5E1]'
                        }`}
                      />
                      <InlineFieldError
                        id="rev-revoke-reason-error"
                        message={resolveReviewFieldError('revocation_reason')}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestRevokeCompany}
                      className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-[#C24141] hover:bg-red-100 cursor-pointer"
                    >
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{cp.modalRevokeBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#DFE5EB] pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={() => setReviewingCompany(null)}
                className="min-h-11 w-full sm:w-auto rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleRequestApproveCompany}
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{cp.modalApproveBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmCompanyAction !== null}
        locale={locale}
        title={
          confirmCompanyAction === 'approve'
            ? interpolate(cp.confirmApproveTitle, { company: reviewingCompany?.name || '' })
            : interpolate(cp.confirmRevokeTitle, { company: reviewingCompany?.name || '' })
        }
        description={
          confirmCompanyAction === 'approve'
            ? interpolate(cp.confirmApproveDesc, { loi: reviewForm.loi_reference.trim() })
            : cp.confirmRevokeDesc
        }
        confirmLabel={
          confirmCompanyAction === 'approve' ? cp.confirmApproveBtn : cp.confirmRevokeBtn
        }
        variant={confirmCompanyAction === 'revoke' ? 'danger' : 'primary'}
        busy={companyBusy}
        onConfirm={executeCompanyDecision}
        onCancel={() => setConfirmCompanyAction(null)}
      />
    </div>
  );
}
