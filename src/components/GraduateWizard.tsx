import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { api, ApiError, type AuthResponse } from '../lib/apiClient';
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
  getConfirmPasswordStatus,
  validateGraduateWizardStep,
  validatePortfolioUrl,
  type ProfileLengthFieldKey,
  type WizardFieldErrorCode,
  type WizardValidationFieldKey,
} from '../shared/logic';
import type { EmploymentStatus, QualificationLevel, TranscriptStatus } from '../shared/types';
import {
  TRANSLATIONS,
  getAvailabilityLabel,
  getDisciplineLabel,
  getEmploymentStatusLabel,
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
  ConfirmDialog,
  DemoModeBanner,
  ErrorAlert,
  InlineFieldError,
  LanguageToggle,
  SaharaBrandMark,
  SkillTagInput,
  SuccessBanner,
  TermHint,
  focusFieldById,
} from './SharedUI';

const DRAFT_STORAGE_KEY = 'sahara_grad_wizard_draft_v2';

interface WizardFormState {
  // Step 1
  full_name: string;
  email: string;
  password: string;
  phone: string;
  // Step 2
  institution: string;
  faculty: string;
  qualification_level: QualificationLevel;
  programme: string;
  graduation_year: string;
  transcript_status: TranscriptStatus;
  // Step 3
  discipline_preset: string;
  technical_skills: string[];
  practical_skills: string[];
  soft_skills: string[];
  fyp_title: string;
  fyp_summary: string;
  fyp_not_applicable: boolean;
  internship_org: string;
  internship_role: string;
  internship_summary: string;
  internship_not_applicable: boolean;
  certifications: string[];
  // Step 4
  employment_status: EmploymentStatus;
  preferred_field: string;
  preferred_location: string;
  availability: string;
  experience_years: string;
  expected_salary_rm: string;
  languages: string[];
  portfolio_url: string;
  career_summary: string;
  // Step 5 (never pre-select employer_preview_consent!)
  account_consent: boolean;
  employer_preview_consent: boolean;
}

const INITIAL_FORM: WizardFormState = {
  full_name: '',
  email: '',
  password: '',
  phone: '',
  institution: 'Universiti Malaysia Sabah (UMS)',
  faculty: '',
  qualification_level: '',
  programme: '',
  graduation_year: '',
  transcript_status: '',
  discipline_preset: 'Software Engineering',
  technical_skills: [],
  practical_skills: [],
  soft_skills: [],
  fyp_title: '',
  fyp_summary: '',
  fyp_not_applicable: false,
  internship_org: '',
  internship_role: '',
  internship_summary: '',
  internship_not_applicable: false,
  certifications: [],
  employment_status: '',
  preferred_field: '',
  preferred_location: '',
  availability: '',
  experience_years: '',
  expected_salary_rm: '',
  languages: [],
  portfolio_url: '',
  career_summary: '',
  account_consent: false,
  employer_preview_consent: false,
};

type WizardStoredFieldError = WizardFieldErrorCode | { serverRaw: string };

const WIZARD_STEP_FIELDS: Record<1 | 2 | 3 | 4 | 5, WizardValidationFieldKey[]> = {
  1: ['full_name', 'email', 'password', 'confirm_password', 'phone'],
  2: ['institution', 'faculty', 'qualification_level', 'programme', 'graduation_year'],
  3: ['fyp_title', 'fyp_summary', 'internship_org', 'internship_role', 'internship_summary'],
  4: ['preferred_field', 'career_summary', 'expected_salary_rm', 'portfolio_url'],
  5: ['account_consent'],
};

const WIZARD_FIELD_STEP_MAP: Record<WizardValidationFieldKey, 1 | 2 | 3 | 4 | 5> = {
  full_name: 1,
  email: 1,
  password: 1,
  confirm_password: 1,
  phone: 1,
  institution: 2,
  faculty: 2,
  qualification_level: 2,
  programme: 2,
  graduation_year: 2,
  fyp_title: 3,
  fyp_summary: 3,
  internship_org: 3,
  internship_role: 3,
  internship_summary: 3,
  preferred_field: 4,
  career_summary: 4,
  expected_salary_rm: 4,
  portfolio_url: 4,
  account_consent: 5,
};

const WIZARD_FIELD_ELEMENT_IDS: Record<WizardValidationFieldKey, string> = {
  full_name: 'wiz-name',
  email: 'wiz-email',
  password: 'wiz-password',
  confirm_password: 'wiz-confirm-password',
  phone: 'wiz-phone',
  institution: 'wiz-institution',
  faculty: 'wiz-faculty',
  qualification_level: 'wiz-qual',
  programme: 'wiz-programme',
  graduation_year: 'wiz-year',
  fyp_title: 'wiz-fyp-title',
  fyp_summary: 'wiz-fyp-summary',
  internship_org: 'wiz-int-org',
  internship_role: 'wiz-int-role',
  internship_summary: 'wiz-int-summary',
  preferred_field: 'wiz-pref-field',
  career_summary: 'wiz-career-summary',
  expected_salary_rm: 'wiz-salary',
  portfolio_url: 'wiz-portfolio',
  account_consent: 'wiz-account-consent',
};

interface GraduateWizardProps {
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  isDemoMode: boolean;
  onCancel: () => void;
  onComplete: (auth: AuthResponse) => void;
}

export function GraduateWizard({
  locale,
  onLocaleChange,
  isDemoMode,
  onCancel,
  onComplete,
}: GraduateWizardProps) {
  const t = TRANSLATIONS[locale];
  const w = t.wizard;
  const stepLabels = [w.step1, w.step2, w.step3, w.step4, w.step5];

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<WizardFormState>(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<WizardFormState> & {
          confirmPassword?: unknown;
          confirm_password?: unknown;
        };
        const {
          confirmPassword: _ignoredConfirmCamel,
          confirm_password: _ignoredConfirmSnake,
          ...safeParsed
        } = parsed;
        // Never restore passwords or explicit consent checkboxes from local storage
        return {
          ...INITIAL_FORM,
          ...safeParsed,
          password: '',
          account_consent: false,
          employer_preview_consent: false,
        };
      }
    } catch {
      // ignore local storage issues
    }
    return INITIAL_FORM;
  });

  // Kept strictly in transient component state so it is never persisted in drafts or sent to API
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [maxStepReached, setMaxStepReached] = useState(1);
  const [showExtraSkills, setShowExtraSkills] = useState(false);
  const [showOptionalPrefs, setShowOptionalPrefs] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<WizardValidationFieldKey, WizardStoredFieldError>>
  >({});
  const [touchedFields, setTouchedFields] = useState<
    Partial<Record<WizardValidationFieldKey, boolean>>
  >({});
  const [draftSavedNotice, setDraftSavedNotice] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedAuth, setCompletedAuth] = useState<AuthResponse | null>(null);

  const clearSensitivePasswordState = () => {
    setForm((prev) => (prev.password ? { ...prev, password: '' } : prev));
    setConfirmPassword('');
    setConfirmPasswordTouched(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFieldErrors((prev) => {
      if (!prev.password && !prev.confirm_password) return prev;
      const next = { ...prev };
      delete next.password;
      delete next.confirm_password;
      return next;
    });
  };

  const handleExitWizard = () => {
    clearSensitivePasswordState();
    onCancel();
  };

  const confirmPasswordStatus = getConfirmPasswordStatus(
    form.password,
    confirmPassword,
    confirmPasswordTouched
  );

  const buildValidationInput = (
    nextForm: WizardFormState = form,
    nextConfirmPassword: string = confirmPassword
  ) => ({
    full_name: nextForm.full_name,
    email: nextForm.email,
    password: nextForm.password,
    confirmPassword: nextConfirmPassword,
    phone: nextForm.phone,
    institution: nextForm.institution,
    faculty: nextForm.faculty,
    qualification_level: nextForm.qualification_level,
    programme: nextForm.programme,
    graduation_year: nextForm.graduation_year,
    fyp_title: nextForm.fyp_not_applicable ? '' : nextForm.fyp_title,
    fyp_summary: nextForm.fyp_not_applicable ? '' : nextForm.fyp_summary,
    internship_org: nextForm.internship_not_applicable ? '' : nextForm.internship_org,
    internship_role: nextForm.internship_not_applicable ? '' : nextForm.internship_role,
    internship_summary: nextForm.internship_not_applicable ? '' : nextForm.internship_summary,
    preferred_field: nextForm.preferred_field,
    career_summary: nextForm.career_summary,
    expected_salary_rm: nextForm.expected_salary_rm,
    portfolio_url: nextForm.portfolio_url,
    account_consent: nextForm.account_consent,
  });

  const resolveFieldError = (field: WizardValidationFieldKey): string | undefined => {
    const raw = fieldErrors[field];
    if (!raw) return undefined;
    if (typeof raw === 'object' && 'serverRaw' in raw) {
      return localizeErrorMessage(raw.serverRaw, locale);
    }
    switch (raw) {
      case 'required_name':
        return w.errName;
      case 'required_email':
        return w.errEmailRequired;
      case 'invalid_email':
        return w.errEmail;
      case 'required_password':
        return w.errPasswordRequired;
      case 'weak_password':
        return w.createPasswordHint;
      case 'required_confirm_password':
        return w.errConfirmPasswordRequired;
      case 'password_mismatch':
        return w.errPasswordMismatch;
      case 'required_institution':
        return w.errInstitution;
      case 'required_qualification':
        return w.errQualification;
      case 'required_programme':
        return w.errProgramme;
      case 'required_grad_year':
        return w.errGradYear;
      case 'invalid_grad_year':
        return w.errGradYearRange;
      case 'invalid_salary':
        return w.errExpectedSalary;
      case 'invalid_portfolio': {
        const urlCheck = validatePortfolioUrl(form.portfolio_url);
        return localizeErrorMessage(urlCheck.error || w.errPortfolio, locale);
      }
      case 'required_consent':
        return w.errConsent;
      case 'pdpa_mykad':
        return w.errMyKad;
      case 'max_length': {
        const max = PROFILE_FIELD_MAX_LENGTHS[field as ProfileLengthFieldKey];
        return max
          ? interpolate(w.errMaxLength, { max: max.toLocaleString('en-US') })
          : undefined;
      }
      default:
        return undefined;
    }
  };

  const revalidateSingleField = (
    field: WizardValidationFieldKey,
    nextForm: WizardFormState = form,
    nextConfirm: string = confirmPassword
  ) => {
    const stepNum = WIZARD_FIELD_STEP_MAP[field];
    const stepErrors = validateGraduateWizardStep(
      stepNum,
      buildValidationInput(nextForm, nextConfirm)
    );
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (stepErrors[field]) {
        next[field] = stepErrors[field];
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleFieldBlur = (field: WizardValidationFieldKey) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
    revalidateSingleField(field);
  };

  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty && !completedAuth) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [isDirty, completedAuth]);

  const updateField = <K extends keyof WizardFormState>(key: K, value: WizardFormState[K]) => {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);
    setIsDirty(true);
    setError('');
    setDraftSavedNotice('');

    if (key in WIZARD_FIELD_STEP_MAP) {
      const fieldKey = key as WizardValidationFieldKey;
      if (fieldErrors[fieldKey] || touchedFields[fieldKey]) {
        revalidateSingleField(fieldKey, nextForm, confirmPassword);
      }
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

    if (key === 'password' && (confirmPasswordTouched || confirmPassword.length > 0)) {
      revalidateSingleField('confirm_password', nextForm, confirmPassword);
    }
  };

  const toggleLanguage = (lang: string) => {
    const exists = form.languages.includes(lang);
    updateField(
      'languages',
      exists ? form.languages.filter((l) => l !== lang) : [...form.languages, lang]
    );
  };

  const handleSaveDraft = () => {
    try {
      const {
        password: _omittedPassword,
        account_consent: _omittedAccountConsent,
        employer_preview_consent: _omittedPreviewConsent,
        ...safeDraft
      } = form;
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(safeDraft));
      setDraftSavedNotice(w.draftSavedMsg);
      setIsDirty(false);
    } catch {
      setError(w.draftSaveErr);
    }
  };

  const validateStepAndFocus = (targetStep: 1 | 2 | 3 | 4 | 5): boolean => {
    setError('');
    const stepErrors = validateGraduateWizardStep(targetStep, buildValidationInput());
    const stepFields = WIZARD_STEP_FIELDS[targetStep];

    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const field of stepFields) {
        if (stepErrors[field]) {
          next[field] = stepErrors[field];
        } else {
          delete next[field];
        }
      }
      return next;
    });

    if (targetStep === 1 && stepErrors.confirm_password) {
      setConfirmPasswordTouched(true);
    }

    const firstInvalidField = stepFields.find((field) => Boolean(stepErrors[field]));
    if (firstInvalidField) {
      setTouchedFields((prev) => {
        const next = { ...prev };
        for (const field of stepFields) {
          if (stepErrors[field]) next[field] = true;
        }
        return next;
      });

      const needsStepSwitch = step !== targetStep;
      const needsExpandOptional =
        targetStep === 4 &&
        (Boolean(stepErrors.expected_salary_rm) || Boolean(stepErrors.portfolio_url));

      if (needsStepSwitch) {
        setStep(targetStep);
      }
      if (needsExpandOptional) {
        setShowOptionalPrefs(true);
      }

      const targetId = WIZARD_FIELD_ELEMENT_IDS[firstInvalidField];
      if (needsStepSwitch || needsExpandOptional) {
        window.setTimeout(() => focusFieldById(targetId), 50);
      } else {
        focusFieldById(targetId);
      }
      return false;
    }

    return true;
  };

  const goNext = () => {
    if (!validateStepAndFocus(step as 1 | 2 | 3 | 4 | 5)) return;
    const next = Math.min(5, step + 1);
    setStep(next);
    setMaxStepReached((prev) => Math.max(prev, next));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setError('');
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToStep = (targetStep: number) => {
    if (targetStep === step) return;
    if (targetStep < step) {
      setError('');
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetStep <= maxStepReached && validateStepAndFocus(step as 1 | 2 | 3 | 4 | 5)) {
      setStep(targetStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmitProfile = async () => {
    setError('');
    for (const stepNum of [1, 2, 3, 4, 5] as const) {
      if (!validateStepAndFocus(stepNum)) {
        return;
      }
    }

    const arrayPdpa = containsSensitiveIdData({
      technical_skills: form.technical_skills,
      practical_skills: form.practical_skills,
      soft_skills: form.soft_skills,
      certifications: form.certifications,
    });
    if (arrayPdpa.blocked) {
      setStep(3);
      setError(localizeErrorMessage(arrayPdpa.reason || w.errMyKad, locale));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.registerGraduate({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim(),
        institution: form.institution.trim(),
        faculty: form.faculty.trim(),
        qualification_level: form.qualification_level,
        programme: form.programme.trim(),
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        transcript_status: form.transcript_status,
        technical_skills: form.technical_skills,
        practical_skills: form.practical_skills,
        soft_skills: form.soft_skills,
        fyp_title: form.fyp_not_applicable ? '' : form.fyp_title.trim(),
        fyp_summary: form.fyp_not_applicable ? '' : form.fyp_summary.trim(),
        fyp_not_applicable: form.fyp_not_applicable,
        internship_org: form.internship_not_applicable ? '' : form.internship_org.trim(),
        internship_role: form.internship_not_applicable ? '' : form.internship_role.trim(),
        internship_summary: form.internship_not_applicable ? '' : form.internship_summary.trim(),
        internship_not_applicable: form.internship_not_applicable,
        certifications: form.certifications,
        employment_status: form.employment_status,
        preferred_field: form.preferred_field.trim(),
        preferred_location: form.preferred_location,
        availability: form.availability,
        experience_years: form.experience_years,
        expected_salary_rm: form.expected_salary_rm.trim() ? Number(form.expected_salary_rm) : null,
        languages: form.languages,
        portfolio_url: form.portfolio_url.trim(),
        career_summary: form.career_summary.trim(),
        account_consent: form.account_consent,
        employer_preview_consent: form.employer_preview_consent,
      });

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      clearSensitivePasswordState();
      setIsDirty(false);
      setCompletedAuth(res);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 409 || /already exists|already registered/i.test(err.message))
      ) {
        setFieldErrors((prev) => ({ ...prev, email: { serverRaw: err.message } }));
        setTouchedFields((prev) => ({ ...prev, email: true }));
        setStep(1);
        window.setTimeout(() => focusFieldById('wiz-email'), 50);
        return;
      }
      setError(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, locale)
          : w.errSaveProfile
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation Screen
  if (completedAuth) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] text-[#102536]">
        {isDemoMode && <DemoModeBanner locale={locale} compact />}
        <header className="border-b border-[#DFE5EB] bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-3.5">
            <SaharaBrandMark locale={locale} size="sm" />
            <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
          </div>
        </header>
        <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-12 text-center sm:py-20">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E6F7F5] text-[#16835D]">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>
          <h1 className="mt-6 text-2xl font-bold text-[#102536] sm:text-3xl">{w.doneTitle}</h1>
          <p className="mt-3 text-base leading-relaxed text-[#607080]">
            {interpolate(w.doneBody, { name: completedAuth.user?.full_name || '' })}
          </p>
          <button
            type="button"
            onClick={() => onComplete(completedAuth)}
            className="sahara-btn-interactive mt-8 inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-7 py-3 text-base font-semibold text-white hover:bg-[#006B63] cursor-pointer"
          >
            <span>{w.doneCta}</span>
            <ArrowRight className="sahara-icon-shift h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  const extraSkillsCount =
    form.practical_skills.length + form.soft_skills.length + form.certifications.length;

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#102536]">
      {isDemoMode && <DemoModeBanner locale={locale} compact />}

      <header className="border-b border-[#DFE5EB] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-3.5">
          <SaharaBrandMark
            locale={locale}
            size="sm"
            onClick={() => (isDirty ? setLeaveConfirmOpen(true) : handleExitWizard())}
          />
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
            <button
              type="button"
              onClick={() => (isDirty ? setLeaveConfirmOpen(true) : handleExitWizard())}
              className="inline-flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[#607080] hover:bg-[#F5F7FA] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{w.exitShort}</span>
              <span className="hidden sm:inline">{w.exitFull}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:py-12">
        <div className="mb-6 sm:mb-8">
          <p className="text-sm font-semibold text-[#008278]">
            {interpolate(w.stepCounter, { step, label: stepLabels[step - 1] })}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#102536] sm:text-3xl">
            {w.pageTitle}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#607080]">
            {w.pageSubtitlePrefix} <span className="font-semibold text-[#C24141]">*</span>{' '}
            {w.pageSubtitleSuffix}
          </p>

          {/* Progress Stepper */}
          <ol aria-label={w.stepsAria} className="mt-5 grid grid-cols-5 gap-2">
            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              const isDone = num < step;
              const isCurrent = num === step;
              const canJump = num <= maxStepReached && num !== step;
              return (
                <li key={num} className="space-y-1.5">
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => jumpToStep(num)}
                    aria-label={interpolate(w.stepAria, { num, label })}
                    className={`flex min-h-10 w-full flex-col justify-center rounded-md py-2 text-left sm:min-h-0 sm:justify-start ${
                      canJump ? 'cursor-pointer group' : 'cursor-default'
                    }`}
                    aria-current={isCurrent ? 'step' : undefined}
                  >
                    <div
                      className={`h-2 rounded-full transition-colors ${
                        isDone || isCurrent ? 'bg-[#008278]' : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`mt-1.5 hidden text-xs sm:block ${
                        isCurrent
                          ? 'font-semibold text-[#0D2942]'
                          : canJump
                          ? 'text-[#607080] group-hover:text-[#0D2942] group-hover:underline'
                          : 'text-[#607080]'
                      }`}
                    >
                      {num}. {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="space-y-5">
          {error && (
            <ErrorAlert message={error} locale={locale} onDismiss={() => setError('')} />
          )}
          {draftSavedNotice && (
            <SuccessBanner
              message={draftSavedNotice}
              locale={locale}
              onDismiss={() => setDraftSavedNotice('')}
            />
          )}

          <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-8">
            <div key={step} className="sahara-page-enter">
            {/* STEP 1: BASIC INFORMATION */}
            {step === 1 && (
              <div
                className="space-y-5"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                    e.preventDefault();
                    goNext();
                  }
                }}
              >
                <div>
                  <h2 className="text-xl font-bold text-[#102536]">{w.s1Title}</h2>
                  <p className="mt-1 text-sm text-[#607080]">{w.s1Desc}</p>
                </div>

                <div>
                  <label htmlFor="wiz-name" className="block text-sm font-semibold text-[#102536]">
                    {w.fullNameLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="wiz-name"
                    type="text"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.full_name) || undefined}
                    aria-describedby={fieldErrors.full_name ? 'wiz-name-error' : undefined}
                    value={form.full_name}
                    onChange={(e) => updateField('full_name', e.target.value)}
                    onBlur={() => handleFieldBlur('full_name')}
                    placeholder={w.fullNamePlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.full_name ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="wiz-name-error" message={resolveFieldError('full_name')} />
                </div>

                <div>
                  <label htmlFor="wiz-email" className="block text-sm font-semibold text-[#102536]">
                    {w.personalEmailLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="wiz-email"
                    type="email"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.email) || undefined}
                    aria-describedby={fieldErrors.email ? 'wiz-email-error' : undefined}
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    onBlur={() => handleFieldBlur('email')}
                    placeholder={w.personalEmailPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.email ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="wiz-email-error" message={resolveFieldError('email')} />
                </div>

                <div>
                  <label
                    htmlFor="wiz-password"
                    className="block text-sm font-semibold text-[#102536]"
                  >
                    {w.createPasswordLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="wiz-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.password) || undefined}
                      aria-describedby="wiz-password-feedback"
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      onBlur={() => handleFieldBlur('password')}
                      placeholder={w.createPasswordPlaceholder}
                      className={`min-h-11 w-full rounded-lg border py-2.5 pl-3.5 pr-12 text-base ${
                        fieldErrors.password ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword ? t.auth.hidePasswordAria : t.auth.showPasswordAria
                      }
                      aria-pressed={showPassword}
                      className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-md text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.password ? (
                    <p
                      id="wiz-password-feedback"
                      role="status"
                      aria-live="polite"
                      className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#C24141]"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{resolveFieldError('password')}</span>
                    </p>
                  ) : (
                    <p id="wiz-password-feedback" className="mt-1.5 text-xs text-[#607080]">
                      {w.createPasswordHint}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="wiz-confirm-password"
                    className="block text-sm font-semibold text-[#102536]"
                  >
                    {w.confirmPasswordLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="wiz-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      aria-required="true"
                      aria-invalid={
                        confirmPasswordStatus === 'missing' || confirmPasswordStatus === 'mismatch'
                          ? true
                          : undefined
                      }
                      aria-describedby={
                        confirmPasswordStatus !== 'idle'
                          ? 'wiz-confirm-password-feedback'
                          : undefined
                      }
                      value={confirmPassword}
                      onChange={(e) => {
                        const nextConfirm = e.target.value;
                        setConfirmPassword(nextConfirm);
                        setConfirmPasswordTouched(true);
                        setIsDirty(true);
                        setError('');
                        setDraftSavedNotice('');
                        revalidateSingleField('confirm_password', form, nextConfirm);
                      }}
                      onBlur={() => {
                        setConfirmPasswordTouched(true);
                        revalidateSingleField('confirm_password', form, confirmPassword);
                      }}
                      placeholder={w.confirmPasswordPlaceholder}
                      className={`min-h-11 w-full rounded-lg border py-2.5 pl-3.5 pr-12 text-base ${
                        confirmPasswordStatus === 'missing' || confirmPasswordStatus === 'mismatch'
                          ? 'border-[#C24141]'
                          : confirmPasswordStatus === 'match'
                          ? 'border-[#16835D]'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword
                          ? w.hideConfirmPasswordAria
                          : w.showConfirmPasswordAria
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-md text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {confirmPasswordStatus === 'missing' && (
                    <InlineFieldError
                      id="wiz-confirm-password-feedback"
                      message={w.errConfirmPasswordRequired}
                    />
                  )}
                  {confirmPasswordStatus === 'mismatch' && (
                    <InlineFieldError
                      id="wiz-confirm-password-feedback"
                      message={w.errPasswordMismatch}
                    />
                  )}
                  {confirmPasswordStatus === 'match' && (
                    <p
                      id="wiz-confirm-password-feedback"
                      role="status"
                      aria-live="polite"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#16835D]"
                    >
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{w.passwordsMatch}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="wiz-phone" className="block text-sm font-semibold text-[#102536]">
                    {w.phoneLabel}{' '}
                    <span className="font-normal text-[#607080]">{w.optionalTag}</span>
                  </label>
                  <input
                    id="wiz-phone"
                    type="tel"
                    aria-invalid={Boolean(fieldErrors.phone) || undefined}
                    aria-describedby={fieldErrors.phone ? 'wiz-phone-error' : 'wiz-phone-hint'}
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    onBlur={() => handleFieldBlur('phone')}
                    placeholder={w.phonePlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.phone ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  {fieldErrors.phone ? (
                    <InlineFieldError id="wiz-phone-error" message={resolveFieldError('phone')} />
                  ) : (
                    <p id="wiz-phone-hint" className="mt-1.5 text-xs text-[#607080]">
                      {w.phoneHint}
                    </p>
                  )}
                </div>

                <div className="flex items-start gap-2.5 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-3.5 text-xs text-[#0D2942]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{w.privacyReminder}</span>
                </div>
              </div>
            )}

            {/* STEP 2: EDUCATION */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-[#102536]">{w.s2Title}</h2>
                  <p className="mt-1 text-sm text-[#607080]">{w.s2Desc}</p>
                </div>

                <TermHint term={w.stemTvetTerm} explanation={w.stemTvetExplain} />

                <div>
                  <label
                    htmlFor="wiz-institution"
                    className="block text-sm font-semibold text-[#102536]"
                  >
                    {w.institutionLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="wiz-institution"
                    type="text"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.institution) || undefined}
                    aria-describedby={
                      fieldErrors.institution ? 'wiz-institution-error' : undefined
                    }
                    value={form.institution}
                    onChange={(e) => updateField('institution', e.target.value)}
                    onBlur={() => handleFieldBlur('institution')}
                    placeholder={w.institutionPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.institution ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError
                    id="wiz-institution-error"
                    message={resolveFieldError('institution')}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wiz-faculty"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.facultyLabel}
                    </label>
                    <input
                      id="wiz-faculty"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.faculty) || undefined}
                      aria-describedby={fieldErrors.faculty ? 'wiz-faculty-error' : undefined}
                      value={form.faculty}
                      onChange={(e) => updateField('faculty', e.target.value)}
                      onBlur={() => handleFieldBlur('faculty')}
                      placeholder={w.facultyPlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.faculty ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError
                      id="wiz-faculty-error"
                      message={resolveFieldError('faculty')}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wiz-qual"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.qualificationLabel} <span className="text-[#C24141]">*</span>
                    </label>
                    <select
                      id="wiz-qual"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.qualification_level) || undefined}
                      aria-describedby={
                        fieldErrors.qualification_level ? 'wiz-qual-error' : undefined
                      }
                      value={form.qualification_level}
                      onChange={(e) =>
                        updateField('qualification_level', e.target.value as QualificationLevel)
                      }
                      onBlur={() => handleFieldBlur('qualification_level')}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                        fieldErrors.qualification_level ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    >
                      <option value="">{w.selectQualification}</option>
                      {QUALIFICATION_LEVEL_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getQualificationLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                    <InlineFieldError
                      id="wiz-qual-error"
                      message={resolveFieldError('qualification_level')}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wiz-programme"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.programmeLabel} <span className="text-[#C24141]">*</span>
                    </label>
                    <input
                      id="wiz-programme"
                      type="text"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.programme) || undefined}
                      aria-describedby={fieldErrors.programme ? 'wiz-programme-error' : undefined}
                      value={form.programme}
                      onChange={(e) => updateField('programme', e.target.value)}
                      onBlur={() => handleFieldBlur('programme')}
                      placeholder={w.programmePlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.programme ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError
                      id="wiz-programme-error"
                      message={resolveFieldError('programme')}
                    />
                  </div>
                  <div>
                    <label htmlFor="wiz-year" className="block text-sm font-semibold text-[#102536]">
                      {w.gradYearLabel} <span className="text-[#C24141]">*</span>
                    </label>
                    <select
                      id="wiz-year"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.graduation_year) || undefined}
                      aria-describedby={fieldErrors.graduation_year ? 'wiz-year-error' : undefined}
                      value={form.graduation_year}
                      onChange={(e) => updateField('graduation_year', e.target.value)}
                      onBlur={() => handleFieldBlur('graduation_year')}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                        fieldErrors.graduation_year ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    >
                      <option value="">{w.selectYear}</option>
                      {GRADUATION_YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={String(yr)}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <InlineFieldError
                      id="wiz-year-error"
                      message={resolveFieldError('graduation_year')}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wiz-transcript"
                    className="block text-sm font-semibold text-[#102536]"
                  >
                    {w.transcriptLabel}
                  </label>
                  <select
                    id="wiz-transcript"
                    value={form.transcript_status}
                    onChange={(e) =>
                      updateField('transcript_status', e.target.value as TranscriptStatus)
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
                  <p className="mt-1.5 text-xs text-[#607080]">{w.transcriptHint}</p>
                </div>
              </div>
            )}

            {/* STEP 3: SKILLS & EXPERIENCE */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#102536]">{w.s3Title}</h2>
                  <p className="mt-1 text-sm text-[#607080]">{w.s3Desc}</p>
                </div>

                <div>
                  <label
                    htmlFor="wiz-discipline-examples"
                    className="block text-sm font-semibold text-[#102536]"
                  >
                    {w.disciplineExamplesLabel}
                  </label>
                  <select
                    id="wiz-discipline-examples"
                    value={form.discipline_preset}
                    onChange={(e) => updateField('discipline_preset', e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                  >
                    {Object.keys(DISCIPLINE_SKILL_SUGGESTIONS).map((disc) => (
                      <option key={disc} value={disc}>
                        {getDisciplineLabel(disc, locale)}
                      </option>
                    ))}
                  </select>
                </div>

                <SkillTagInput
                  id="wiz-tech-skills"
                  label={w.techSkillsLabel}
                  helperText={w.techSkillsHelper}
                  tags={form.technical_skills}
                  onChange={(tags) => updateField('technical_skills', tags)}
                  suggestions={DISCIPLINE_SKILL_SUGGESTIONS[form.discipline_preset] || []}
                  locale={locale}
                />

                {/* Final-Year Project */}
                <div className="space-y-3 border-t border-[#DFE5EB] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#102536]">{w.fypHeading}</h3>
                    <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.fyp_not_applicable}
                        onChange={(e) => updateField('fyp_not_applicable', e.target.checked)}
                        className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
                      />
                      <span>{w.fypSkip}</span>
                    </label>
                  </div>
                  <TermHint term={w.fypTerm} explanation={w.fypExplain} />
                  {!form.fyp_not_applicable && (
                    <div className="space-y-3">
                      <div>
                        <input
                          id="wiz-fyp-title"
                          type="text"
                          aria-label={w.fypTitleAria}
                          aria-invalid={Boolean(fieldErrors.fyp_title) || undefined}
                          aria-describedby={
                            fieldErrors.fyp_title ? 'wiz-fyp-title-error' : undefined
                          }
                          value={form.fyp_title}
                          onChange={(e) => updateField('fyp_title', e.target.value)}
                          onBlur={() => handleFieldBlur('fyp_title')}
                          placeholder={w.fypTitlePlaceholder}
                          className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.fyp_title ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="wiz-fyp-title-error"
                          message={resolveFieldError('fyp_title')}
                        />
                      </div>
                      <div>
                        <textarea
                          id="wiz-fyp-summary"
                          rows={2}
                          aria-label={w.fypSummaryAria}
                          aria-invalid={Boolean(fieldErrors.fyp_summary) || undefined}
                          aria-describedby={
                            fieldErrors.fyp_summary ? 'wiz-fyp-summary-error' : undefined
                          }
                          value={form.fyp_summary}
                          onChange={(e) => updateField('fyp_summary', e.target.value)}
                          onBlur={() => handleFieldBlur('fyp_summary')}
                          placeholder={w.fypSummaryPlaceholder}
                          className={`w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.fyp_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="wiz-fyp-summary-error"
                          message={resolveFieldError('fyp_summary')}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Internship / OJT */}
                <div className="space-y-3 border-t border-[#DFE5EB] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#102536]">{w.internshipHeading}</h3>
                    <label className="inline-flex min-h-10 items-center gap-2.5 py-1 text-sm text-[#607080] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.internship_not_applicable}
                        onChange={(e) => updateField('internship_not_applicable', e.target.checked)}
                        className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
                      />
                      <span>{w.internshipSkip}</span>
                    </label>
                  </div>
                  <TermHint term={w.internshipTerm} explanation={w.internshipExplain} />
                  {!form.internship_not_applicable && (
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <input
                            id="wiz-int-org"
                            type="text"
                            aria-label={w.internshipOrgAria}
                            aria-invalid={Boolean(fieldErrors.internship_org) || undefined}
                            aria-describedby={
                              fieldErrors.internship_org ? 'wiz-int-org-error' : undefined
                            }
                            value={form.internship_org}
                            onChange={(e) => updateField('internship_org', e.target.value)}
                            onBlur={() => handleFieldBlur('internship_org')}
                            placeholder={w.internshipOrgPlaceholder}
                            className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                              fieldErrors.internship_org ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="wiz-int-org-error"
                            message={resolveFieldError('internship_org')}
                          />
                        </div>
                        <div>
                          <input
                            id="wiz-int-role"
                            type="text"
                            aria-label={w.internshipRoleAria}
                            aria-invalid={Boolean(fieldErrors.internship_role) || undefined}
                            aria-describedby={
                              fieldErrors.internship_role ? 'wiz-int-role-error' : undefined
                            }
                            value={form.internship_role}
                            onChange={(e) => updateField('internship_role', e.target.value)}
                            onBlur={() => handleFieldBlur('internship_role')}
                            placeholder={w.internshipRolePlaceholder}
                            className={`min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                              fieldErrors.internship_role ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <InlineFieldError
                            id="wiz-int-role-error"
                            message={resolveFieldError('internship_role')}
                          />
                        </div>
                      </div>
                      <div>
                        <textarea
                          id="wiz-int-summary"
                          rows={2}
                          aria-label={w.internshipSummaryAria}
                          aria-invalid={Boolean(fieldErrors.internship_summary) || undefined}
                          aria-describedby={
                            fieldErrors.internship_summary ? 'wiz-int-summary-error' : undefined
                          }
                          value={form.internship_summary}
                          onChange={(e) => updateField('internship_summary', e.target.value)}
                          onBlur={() => handleFieldBlur('internship_summary')}
                          placeholder={w.internshipSummaryPlaceholder}
                          className={`w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.internship_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="wiz-int-summary-error"
                          message={resolveFieldError('internship_summary')}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Progressive Disclosure for Additional Skills & Certificates */}
                <div className="rounded-xl border border-[#DFE5EB] bg-[#F5F7FA]">
                  <button
                    type="button"
                    onClick={() => setShowExtraSkills((prev) => !prev)}
                    aria-expanded={showExtraSkills}
                    className="flex w-full min-h-12 items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[#0D2942] hover:bg-[#E6F7F5]/60 rounded-xl cursor-pointer"
                  >
                    <span>
                      {w.extraSkillsToggle}
                      {extraSkillsCount > 0 && (
                        <span className="ml-2 font-mono text-xs text-[#008278]">
                          · {interpolate(w.addedCount, { count: extraSkillsCount })}
                        </span>
                      )}
                    </span>
                    {showExtraSkills ? (
                      <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showExtraSkills && (
                    <div className="sahara-dropdown-enter space-y-5 border-t border-[#DFE5EB] bg-white p-4 rounded-b-xl">
                      <SkillTagInput
                        id="wiz-practical-skills"
                        label={w.practicalSkillsLabel}
                        tags={form.practical_skills}
                        onChange={(tags) => updateField('practical_skills', tags)}
                        suggestions={PRACTICAL_SKILL_SUGGESTIONS}
                        locale={locale}
                      />

                      <SkillTagInput
                        id="wiz-soft-skills"
                        label={w.softSkillsLabel}
                        tags={form.soft_skills}
                        onChange={(tags) => updateField('soft_skills', tags)}
                        suggestions={SOFT_SKILL_SUGGESTIONS}
                        locale={locale}
                      />

                      <SkillTagInput
                        id="wiz-certs"
                        label={w.certsLabel}
                        helperText={w.certsHelper}
                        tags={form.certifications}
                        onChange={(tags) => updateField('certifications', tags)}
                        placeholder={w.certsPlaceholder}
                        locale={locale}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 4: EMPLOYMENT & CAREER PREFERENCES */}
            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-[#102536]">{w.s4Title}</h2>
                  <p className="mt-1 text-sm text-[#607080]">{w.s4Desc}</p>
                </div>

                <fieldset className="space-y-2.5">
                  <legend className="text-sm font-semibold text-[#102536]">
                    {w.currentStatusLegend}
                  </legend>
                  <div className="grid gap-2.5">
                    {EMPLOYMENT_STATUS_OPTIONS.map((opt) => {
                      const active = form.employment_status === opt.value;
                      const copy = getEmploymentStatusOptionCopy(opt.value, locale);
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#0D2942] bg-[#E6F7F5]'
                              : 'border-[#DFE5EB] bg-white hover:border-[#00A99D]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="wizard-employment-status"
                            checked={active}
                            onChange={() => updateField('employment_status', opt.value)}
                            className="mt-1 h-4 w-4 text-[#0D2942]"
                          />
                          <div>
                            <span className="block text-sm font-semibold text-[#102536]">
                              {copy.title}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#607080]">
                              {copy.desc}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="wiz-pref-field"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.preferredFieldLabel}
                    </label>
                    <input
                      id="wiz-pref-field"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.preferred_field) || undefined}
                      aria-describedby={
                        fieldErrors.preferred_field ? 'wiz-pref-field-error' : undefined
                      }
                      value={form.preferred_field}
                      onChange={(e) => updateField('preferred_field', e.target.value)}
                      onBlur={() => handleFieldBlur('preferred_field')}
                      placeholder={w.preferredFieldPlaceholder}
                      className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                        fieldErrors.preferred_field ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    />
                    <InlineFieldError
                      id="wiz-pref-field-error"
                      message={resolveFieldError('preferred_field')}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="wiz-pref-location"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.preferredLocationLabel}
                    </label>
                    <select
                      id="wiz-pref-location"
                      value={form.preferred_location}
                      onChange={(e) => updateField('preferred_location', e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectLocation}</option>
                      {SABAH_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {getLocationLabel(loc, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="wiz-availability"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.availabilityLabel}
                    </label>
                    <select
                      id="wiz-availability"
                      value={form.availability}
                      onChange={(e) => updateField('availability', e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                    >
                      <option value="">{w.selectAvailability}</option>
                      {AVAILABILITY_OPTIONS.map((val) => (
                        <option key={val} value={val}>
                          {getAvailabilityLabel(val, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Career Summary (FIX-04) */}
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label
                      htmlFor="wiz-career-summary"
                      className="block text-sm font-semibold text-[#102536]"
                    >
                      {w.careerSummaryLabel}{' '}
                      <span className="font-normal text-[#607080]">{w.optionalTag}</span>
                    </label>
                    <span
                      className={`text-xs tabular-nums ${
                        form.career_summary.trim().length > PROFILE_FIELD_MAX_LENGTHS.career_summary
                          ? 'font-semibold text-[#C24141]'
                          : 'text-[#607080]'
                      }`}
                    >
                      {interpolate(w.charCount, {
                        count: form.career_summary.trim().length.toLocaleString('en-US'),
                        max: PROFILE_FIELD_MAX_LENGTHS.career_summary.toLocaleString('en-US'),
                      })}
                    </span>
                  </div>
                  <p id="wiz-career-summary-hint" className="mt-1 text-xs text-[#607080]">
                    {w.careerSummaryGuidance}
                  </p>
                  <textarea
                    id="wiz-career-summary"
                    rows={3}
                    aria-invalid={Boolean(fieldErrors.career_summary) || undefined}
                    aria-describedby={
                      fieldErrors.career_summary
                        ? 'wiz-career-summary-error wiz-career-summary-hint'
                        : 'wiz-career-summary-hint'
                    }
                    value={form.career_summary}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      updateField('career_summary', nextVal);
                      if (
                        nextVal.trim().length > PROFILE_FIELD_MAX_LENGTHS.career_summary &&
                        !fieldErrors.career_summary
                      ) {
                        revalidateSingleField(
                          'career_summary',
                          { ...form, career_summary: nextVal },
                          confirmPassword
                        );
                      }
                    }}
                    onBlur={() => handleFieldBlur('career_summary')}
                    placeholder={w.careerSummaryPlaceholder}
                    className={`mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                      fieldErrors.career_summary ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError
                    id="wiz-career-summary-error"
                    message={resolveFieldError('career_summary')}
                  />
                </div>

                {/* Progressive Disclosure for Optional Preferences */}
                <div className="rounded-xl border border-[#DFE5EB] bg-[#F5F7FA]">
                  <button
                    type="button"
                    onClick={() => setShowOptionalPrefs((prev) => !prev)}
                    aria-expanded={showOptionalPrefs}
                    className="flex w-full min-h-12 items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[#0D2942] hover:bg-[#E6F7F5]/60 rounded-xl cursor-pointer"
                  >
                    <span>{w.optionalPrefsToggle}</span>
                    {showOptionalPrefs ? (
                      <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showOptionalPrefs && (
                    <div className="sahara-dropdown-enter space-y-5 border-t border-[#DFE5EB] bg-white p-4 rounded-b-xl">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="wiz-exp" className="block text-sm font-semibold text-[#102536]">
                            {w.experienceLabel}
                          </label>
                          <select
                            id="wiz-exp"
                            value={form.experience_years}
                            onChange={(e) => updateField('experience_years', e.target.value)}
                            className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base"
                          >
                            <option value="">{w.selectExperience}</option>
                            {EXPERIENCE_YEARS_OPTIONS.map((val) => (
                              <option key={val} value={val}>
                                {getExperienceLabel(val, locale)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="wiz-salary"
                            className="block text-sm font-semibold text-[#102536]"
                          >
                            {w.salaryLabel}{' '}
                            <span className="font-normal text-[#607080]">{w.optionalTag}</span>
                          </label>
                          <input
                            id="wiz-salary"
                            type="number"
                            min={0}
                            step={100}
                            aria-invalid={Boolean(fieldErrors.expected_salary_rm) || undefined}
                            aria-describedby={
                              fieldErrors.expected_salary_rm
                                ? 'wiz-salary-error'
                                : 'wiz-salary-hint'
                            }
                            value={form.expected_salary_rm}
                            onChange={(e) => updateField('expected_salary_rm', e.target.value)}
                            onBlur={() => handleFieldBlur('expected_salary_rm')}
                            placeholder={w.salaryPlaceholder}
                            className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base tabular-nums ${
                              fieldErrors.expected_salary_rm
                                ? 'border-[#C24141]'
                                : 'border-[#CBD5E1]'
                            }`}
                          />
                          {fieldErrors.expected_salary_rm ? (
                            <InlineFieldError
                              id="wiz-salary-error"
                              message={resolveFieldError('expected_salary_rm')}
                            />
                          ) : (
                            <p id="wiz-salary-hint" className="mt-1 text-xs text-[#607080]">
                              {w.salaryHint}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <span className="block text-sm font-semibold text-[#102536]">
                          {w.languagesLabel}
                        </span>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {LANGUAGE_OPTIONS.map((lang) => {
                            const active = form.languages.includes(lang);
                            return (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => toggleLanguage(lang)}
                                aria-pressed={active}
                                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#0D2942] bg-[#E6F7F5] text-[#0D2942]'
                                    : 'border-[#CBD5E1] bg-white text-[#607080] hover:border-[#008278]'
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
                        <label
                          htmlFor="wiz-portfolio"
                          className="block text-sm font-semibold text-[#102536]"
                        >
                          {w.portfolioLabel}{' '}
                          <span className="font-normal text-[#607080]">{w.optionalTag}</span>
                        </label>
                        <input
                          id="wiz-portfolio"
                          type="url"
                          aria-invalid={Boolean(fieldErrors.portfolio_url) || undefined}
                          aria-describedby={
                            fieldErrors.portfolio_url ? 'wiz-portfolio-error' : undefined
                          }
                          value={form.portfolio_url}
                          onChange={(e) => updateField('portfolio_url', e.target.value)}
                          onBlur={() => handleFieldBlur('portfolio_url')}
                          placeholder={w.portfolioPlaceholder}
                          className={`mt-1.5 min-h-11 w-full rounded-lg border px-3.5 py-2.5 text-base ${
                            fieldErrors.portfolio_url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="wiz-portfolio-error"
                          message={resolveFieldError('portfolio_url')}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: REVIEW & CONSENT */}
            {step === 5 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-[#102536]">{w.s5Title}</h2>
                  <p className="mt-1 text-sm text-[#607080]">{w.s5Desc}</p>
                </div>

                {/* Readable Summary */}
                <div className="divide-y divide-[#DFE5EB] rounded-xl border border-[#DFE5EB] bg-[#F5F7FA]">
                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-[#102536]">{w.step1}</p>
                      <p className="mt-1 break-words text-[#607080]">
                        {form.full_name} · {form.email}
                        {form.phone ? ` · ${form.phone}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[#DFE5EB] bg-white px-3 text-xs font-semibold text-[#0D2942] hover:bg-[#E6F7F5] cursor-pointer"
                    >
                      {w.editBtn}
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-[#102536]">{w.step2}</p>
                      <p className="mt-1 break-words text-[#607080]">
                        {form.qualification_level
                          ? getQualificationLabel(form.qualification_level, locale)
                          : w.summaryNotSpecified}{' '}
                        {w.summaryInConnector} {form.programme || w.summaryNotSpecified} ·{' '}
                        {form.institution} ({form.graduation_year || w.summaryYearNotSet})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[#DFE5EB] bg-white px-3 text-xs font-semibold text-[#0D2942] hover:bg-[#E6F7F5] cursor-pointer"
                    >
                      {w.editBtn}
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-[#102536]">{w.step3}</p>
                      <p className="mt-1 break-words text-[#607080]">
                        {w.summaryTechSkills}{' '}
                        {form.technical_skills.length > 0
                          ? form.technical_skills.join(', ')
                          : w.summaryNoneAdded}
                      </p>
                      <p className="mt-0.5 break-words text-[#607080]">
                        {w.summaryProject}{' '}
                        {form.fyp_not_applicable
                          ? w.summaryMarkedNa
                          : form.fyp_title || w.summaryNotAdded}
                        {' · '}
                        {w.summaryInternship}{' '}
                        {form.internship_not_applicable
                          ? w.summaryMarkedNa
                          : form.internship_org || w.summaryNotAdded}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[#DFE5EB] bg-white px-3 text-xs font-semibold text-[#0D2942] hover:bg-[#E6F7F5] cursor-pointer"
                    >
                      {w.editBtn}
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-[#102536]">{w.step4}</p>
                      <p className="mt-1 break-words text-[#607080]">
                        {w.summaryStatus}{' '}
                        {form.employment_status
                          ? getEmploymentStatusLabel(form.employment_status, locale)
                          : w.summaryNotSelected}{' '}
                        · {w.summaryLocation}{' '}
                        {form.preferred_location
                          ? getLocationLabel(form.preferred_location, locale)
                          : w.summaryNotSet}{' '}
                        · {w.summaryAvailability}{' '}
                        {form.availability
                          ? getAvailabilityLabel(form.availability, locale)
                          : w.summaryNotSet}
                      </p>
                      {form.career_summary.trim() && (
                        <p className="mt-1 break-words text-[#607080]">
                          {w.summaryCareerSummary}{' '}
                          {form.career_summary.trim().length > 140
                            ? `${form.career_summary.trim().slice(0, 140)}…`
                            : form.career_summary.trim()}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-[#DFE5EB] bg-white px-3 text-xs font-semibold text-[#0D2942] hover:bg-[#E6F7F5] cursor-pointer"
                    >
                      {w.editBtn}
                    </button>
                  </div>
                </div>

                {/* Plain-language Data Use Summary */}
                <div className="rounded-xl border border-[#BEECE8] bg-[#E6F7F5]/70 p-4 text-sm text-[#102536] space-y-2">
                  <p className="font-semibold">{w.dataUseHeading}</p>
                  <ul className="list-disc space-y-1 pl-5 text-[#607080]">
                    <li>
                      <strong>{w.dataUseCollectTitle}</strong> {w.dataUseCollectBody}
                    </li>
                    <li>
                      <strong>{w.dataUseAccessTitle}</strong> {w.dataUseAccessBody}
                    </li>
                    <li>
                      <strong>{w.dataUseEmployerTitle}</strong> {w.dataUseEmployerBody}
                    </li>
                  </ul>
                </div>

                {/* Two Separate Consent Checkboxes */}
                <div className="space-y-3">
                  <div>
                    <label
                      className={`flex items-start gap-3 rounded-xl border bg-white p-4 cursor-pointer ${
                        fieldErrors.account_consent ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                      }`}
                    >
                      <input
                        id="wiz-account-consent"
                        type="checkbox"
                        aria-required="true"
                        aria-invalid={Boolean(fieldErrors.account_consent) || undefined}
                        aria-describedby={
                          fieldErrors.account_consent ? 'wiz-consent-error' : undefined
                        }
                        checked={form.account_consent}
                        onChange={(e) => updateField('account_consent', e.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] text-[#0D2942]"
                      />
                      <span className="text-sm leading-relaxed text-[#102536]">
                        <strong className="font-semibold">{w.consent1Title}</strong>{' '}
                        {w.consent1Body}
                      </span>
                    </label>
                    <InlineFieldError
                      id="wiz-consent-error"
                      message={resolveFieldError('account_consent')}
                    />
                  </div>

                  <label className="flex items-start gap-3 rounded-xl border border-[#DFE5EB] bg-[#F5F7FA] p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.employer_preview_consent}
                      onChange={(e) => updateField('employer_preview_consent', e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] text-[#0D2942]"
                    />
                    <span className="text-sm leading-relaxed text-[#607080]">
                      <strong className="font-semibold text-[#102536]">{w.consent2Title}</strong>{' '}
                      {w.consent2Body}
                    </span>
                  </label>
                </div>
              </div>
            )}
            </div>

            {/* Wizard Footer Controls */}
            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-[#DFE5EB] pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div
                className={`grid gap-2 sm:flex sm:items-center ${
                  step > 1 ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {step > 1 && (
                  <button
                    type="button"
                    onClick={goBack}
                    className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{w.previousBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{w.saveDraftBtn}</span>
                </button>
              </div>

              {step < 5 ? (
                <button
                  type="button"
                  onClick={goNext}
                  className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-6 py-2.5 text-base sm:text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                >
                  <span>{w.continueBtn}</span>
                  <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitProfile}
                  className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-6 py-2.5 text-base sm:text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{submitting ? w.creatingProfile : w.completeProfileBtn}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={leaveConfirmOpen}
        title={w.leaveTitle}
        description={w.leaveDesc}
        confirmLabel={w.leaveConfirm}
        cancelLabel={w.leaveCancel}
        variant="danger"
        locale={locale}
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          handleExitWizard();
        }}
        onCancel={() => setLeaveConfirmOpen(false)}
      />
    </div>
  );
}
