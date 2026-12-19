import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  HelpCircle,
  Info,
  Loader2,
  PlayCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api, ApiError, type AuthResponse } from '../lib/apiClient';
import { TRANSLATIONS, localizeErrorMessage, type Locale } from '../shared/i18n';
import {
  validateLoginInput,
  type LoginFieldErrors,
  type LoginFieldKey,
} from '../shared/logic';
import type { UserRole } from '../shared/types';
import {
  DemoModeBanner,
  ErrorAlert,
  InlineFieldError,
  LanguageToggle,
  SaharaBrandMark,
  SaharaLogoEmblem,
  focusFieldById,
} from './SharedUI';

interface AuthViewProps {
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  isDemoMode: boolean;
  initialRole?: UserRole;
  focusDemo?: boolean;
  onBackHome: () => void;
  onStartGraduateWizard: () => void;
  onOpenDemoModal: (initialRole?: UserRole) => void;
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthView({
  locale,
  onLocaleChange,
  isDemoMode,
  initialRole,
  focusDemo = false,
  onBackHome,
  onStartGraduateWizard,
  onOpenDemoModal,
  onAuthenticated,
}: AuthViewProps) {
  const t = TRANSLATIONS[locale];
  const [mode, setMode] = useState<'demo' | 'account'>(
    focusDemo && isDemoMode ? 'demo' : 'account'
  );
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(initialRole || null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [pageError, setPageError] = useState<{
    serverRaw?: string;
    fallbackKey?: 'errDemoFailed';
  } | null>(null);
  const [authError, setAuthError] = useState<{
    serverRaw?: string;
    fallbackKey?: 'errSignInFailed';
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<LoginFieldKey, boolean>>>({});
  const [showRecoveryHelp, setShowRecoveryHelp] = useState(false);

  const resolvedPageError = pageError
    ? pageError.serverRaw
      ? localizeErrorMessage(pageError.serverRaw, locale)
      : pageError.fallbackKey
      ? t.auth[pageError.fallbackKey]
      : ''
    : '';

  const resolvedAuthError = authError
    ? authError.serverRaw
      ? localizeErrorMessage(authError.serverRaw, locale)
      : authError.fallbackKey
      ? t.auth[authError.fallbackKey]
      : ''
    : '';

  const resetLoginValidation = () => {
    setPageError(null);
    setAuthError(null);
    setFieldErrors({});
    setTouched({});
  };

  const resolveLoginFieldError = (field: LoginFieldKey): string | undefined => {
    if (field === 'email' && fieldErrors.email === 'invalid_email') {
      return t.auth.errInvalidEmail;
    }
    if (field === 'password' && fieldErrors.password === 'missing_password') {
      return t.auth.errMissingPassword;
    }
    return undefined;
  };

  const validateSingleLoginField = (
    field: LoginFieldKey,
    nextEmail: string,
    nextPassword: string
  ) => {
    const nextErrors = validateLoginInput(nextEmail, nextPassword);
    setFieldErrors((prev) => {
      const updated = { ...prev };
      if (nextErrors[field]) {
        updated[field] = nextErrors[field];
      } else {
        delete updated[field];
      }
      return updated;
    });
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setPageError(null);
    const validationErrors = validateLoginInput(email, password);
    if (validationErrors.email || validationErrors.password) {
      setTouched({ email: true, password: true });
      setFieldErrors(validationErrors);
      focusFieldById(validationErrors.email ? 'login-email' : 'login-password');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await api.login(email.trim(), password);
      setAuthError(null);
      onAuthenticated(res);
    } catch (err) {
      setAuthError(
        err instanceof ApiError
          ? { serverRaw: err.message }
          : { fallbackKey: 'errSignInFailed' }
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoEntry = async (role: UserRole) => {
    setPageError(null);
    setAuthError(null);
    setDemoLoadingRole(role);
    try {
      const res = await api.enterDemo(role);
      onAuthenticated(res);
    } catch (err) {
      setPageError(
        err instanceof ApiError
          ? { serverRaw: err.message }
          : { fallbackKey: 'errDemoFailed' }
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#102536]">
      {isDemoMode && <DemoModeBanner locale={locale} compact />}

      <header className="border-b border-[#DFE5EB] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-3.5">
          <SaharaBrandMark locale={locale} size="sm" onClick={onBackHome} />
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[#607080] hover:bg-[#F5F7FA] hover:text-[#0D2942] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.common.backToHome}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10 lg:py-14">
        <div className="space-y-6 sm:space-y-8">
          {/* Clear Mode Switcher (Account vs Interactive Demo) */}
          {isDemoMode && (
            <div className="flex flex-col gap-4 border-b border-[#DFE5EB] pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <SaharaLogoEmblem size="xl" locale={locale} />
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.75rem]">
                    {mode === 'demo' ? t.auth.tryDemoTitle : t.auth.chooseRoleTitle}
                  </h1>
                  <p className="mt-1.5 text-sm sm:text-base text-[#607080]">
                    {mode === 'demo' ? t.auth.tryDemoSubtitle : t.auth.chooseRoleSubtitle}
                  </p>
                </div>
              </div>
              <div
                role="tablist"
                aria-label={t.auth.modeTabAria}
                className="grid w-full grid-cols-2 rounded-xl border border-[#DFE5EB] bg-white p-1 sm:inline-flex sm:w-auto shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'account'}
                  onClick={() => {
                    setMode('account');
                    resetLoginValidation();
                  }}
                  className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-colors cursor-pointer sm:px-4 ${
                    mode === 'account'
                      ? 'bg-[#008278] text-white'
                      : 'text-[#607080] hover:text-[#102536]'
                  }`}
                >
                  {t.auth.tabAccount}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'demo'}
                  onClick={() => {
                    setMode('demo');
                    resetLoginValidation();
                  }}
                  className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition-colors cursor-pointer sm:px-4 ${
                    mode === 'demo'
                      ? 'bg-[#008278] text-white'
                      : 'text-[#607080] hover:text-[#102536]'
                  }`}
                >
                  {t.auth.tabDemo}
                </button>
              </div>
            </div>
          )}

          {!isDemoMode && (
            <div className="flex items-center gap-4 border-b border-[#DFE5EB] pb-5">
              <SaharaLogoEmblem size="xl" locale={locale} />
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.75rem]">
                  {t.auth.chooseRoleTitle}
                </h1>
                <p className="mt-1.5 text-base text-[#607080]">{t.auth.chooseRoleSubtitle}</p>
              </div>
            </div>
          )}

          {resolvedPageError && (
            <ErrorAlert
              message={resolvedPageError}
              locale={locale}
              onDismiss={() => setPageError(null)}
            />
          )}

          {/* VIEW A: INTERACTIVE DEMO PICKER */}
          {mode === 'demo' && isDemoMode && (
            <section aria-labelledby="demo-access-heading" className="space-y-6">
              <div className="rounded-2xl border border-[#BEECE8] bg-[#E6F7F5] p-5 text-sm text-[#0D2942] flex items-start gap-3">
                <PlayCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#008278]" aria-hidden="true" />
                <div>
                  <p id="demo-access-heading" className="font-bold">
                    {t.auth.demoBannerTitle}
                  </p>
                  <p className="mt-0.5 leading-relaxed text-[#173B56]">{t.auth.demoIntroBody}</p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {[
                  {
                    role: 'graduate' as UserRole,
                    title: t.auth.demoGradTitle,
                    who: t.auth.demoGradWho,
                    what: t.auth.demoGradWhat,
                    icon: GraduationCap,
                  },
                  {
                    role: 'cedec_admin' as UserRole,
                    title: t.auth.demoOfficerTitle,
                    who: t.auth.demoOfficerWho,
                    what: t.auth.demoOfficerWhat,
                    icon: Users,
                  },
                  {
                    role: 'employer' as UserRole,
                    title: t.auth.demoEmployerTitle,
                    who: t.auth.demoEmployerWho,
                    what: t.auth.demoEmployerWhat,
                    icon: Building2,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <article
                      key={item.role}
                      className="sahara-card-interactive flex flex-col justify-between rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-2xs"
                    >
                      <div>
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F7F5] text-[#008278]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h2 className="mt-4 text-lg font-bold text-[#0D2942]">{item.title}</h2>
                        <p className="mt-1 text-xs font-semibold text-[#008278]">{item.who}</p>
                        <p className="mt-2.5 text-sm leading-relaxed text-[#607080]">{item.what}</p>
                      </div>
                      <button
                        type="button"
                        disabled={demoLoadingRole !== null}
                        onClick={() => handleDemoEntry(item.role)}
                        className="sahara-btn-interactive mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <span>
                          {demoLoadingRole === item.role ? t.auth.openingPortal : item.title}
                        </span>
                        <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                    </article>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
                <span className="text-[#607080]">{t.auth.demoRegisterPrompt}</span>
                <button
                  type="button"
                  onClick={onStartGraduateWizard}
                  className="inline-flex min-h-11 items-center font-semibold text-[#008278] hover:text-[#0D2942] hover:underline cursor-pointer"
                >
                  {t.hero.primaryCta} →
                </button>
              </div>
            </section>
          )}

          {/* VIEW B: STEP-BY-STEP ROLE SELECTION -> SIGN IN / REGISTER */}
          {mode === 'account' && (
            <div className="space-y-8">
              <section aria-labelledby="role-selection-heading">
                <p id="role-selection-heading" className="text-sm font-semibold text-[#008278]">
                  {t.auth.step1Label}
                </p>
                <div className="mt-3 grid gap-4 md:grid-cols-3">
                  {[
                    {
                      role: 'graduate' as UserRole,
                      title: t.auth.gradRoleLabel,
                      desc: t.auth.gradRoleDesc,
                      icon: GraduationCap,
                    },
                    {
                      role: 'cedec_admin' as UserRole,
                      title: t.auth.officerRoleLabel,
                      desc: t.auth.officerRoleDesc,
                      icon: Users,
                    },
                    {
                      role: 'employer' as UserRole,
                      title: t.auth.employerRoleLabel,
                      desc: t.auth.employerRoleDesc,
                      icon: Building2,
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    const active = selectedRole === card.role;
                    return (
                      <button
                        key={card.role}
                        type="button"
                        onClick={() => {
                          setSelectedRole(card.role);
                          resetLoginValidation();
                        }}
                        aria-pressed={active}
                        className={`sahara-card-interactive flex flex-col items-start rounded-2xl border p-5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#008278] bg-[#E6F7F5] shadow-xs'
                            : 'border-[#DFE5EB] bg-white hover:border-[#00A99D] shadow-2xs'
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-[#008278] text-white'
                              : 'bg-[#E6F7F5] text-[#008278]'
                          }`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="mt-4 text-base font-bold text-[#0D2942]">
                          {card.title}
                        </span>
                        <span className="mt-1.5 text-sm leading-relaxed text-[#607080]">
                          {card.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {!selectedRole ? (
                <div className="rounded-2xl border border-[#DFE5EB] bg-white p-6 text-center text-sm text-[#607080] shadow-2xs">
                  {t.auth.selectRoleHint}
                </div>
              ) : (
                <section
                  key={selectedRole}
                  aria-labelledby="sign-in-heading"
                  className="sahara-page-enter rounded-2xl border border-[#DFE5EB] bg-white p-5 sm:p-8 space-y-6 shadow-2xs"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#008278]">{t.auth.step2Label}</p>
                    <h2 id="sign-in-heading" className="mt-1 text-xl font-bold text-[#0D2942]">
                      {selectedRole === 'graduate'
                        ? t.auth.gradAccessTitle
                        : selectedRole === 'cedec_admin'
                        ? t.auth.officerSignInTitle
                        : t.auth.employerSignInTitle}
                    </h2>
                  </div>

                  {selectedRole === 'graduate' && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-4 sm:p-5">
                      <div className="max-w-lg text-sm text-[#0D2942]">
                        <p className="font-bold">{t.auth.newToSaharaTitle}</p>
                        <p className="mt-1 leading-relaxed text-[#173B56]">
                          {t.auth.newToSaharaBody}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onStartGraduateWizard}
                        className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] transition-colors shrink-0 cursor-pointer"
                      >
                        <span>{t.hero.primaryCta}</span>
                        <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {(selectedRole === 'cedec_admin' || selectedRole === 'employer') && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#DFE5EB] bg-[#F5F7FA] p-4 text-sm text-[#607080]">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]" aria-hidden="true" />
                      <p>
                        {selectedRole === 'cedec_admin'
                          ? isDemoMode
                            ? t.auth.officerInfoDemo
                            : t.auth.officerInfoLive
                          : isDemoMode
                          ? t.auth.employerInfoDemo
                          : t.auth.employerInfoLive}
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleSignIn} className="space-y-4" noValidate>
                    {selectedRole === 'graduate' && (
                      <p className="text-sm font-semibold text-[#102536]">
                        {t.auth.alreadyRegistered}
                      </p>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="login-email"
                          className="block text-sm font-semibold text-[#102536]"
                        >
                          {t.auth.emailLabel}
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          required
                          aria-required="true"
                          aria-invalid={Boolean(fieldErrors.email) || undefined}
                          aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                          value={email}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setEmail(nextVal);
                            setAuthError(null);
                            if (fieldErrors.email || touched.email) {
                              validateSingleLoginField('email', nextVal, password);
                            }
                          }}
                          onBlur={() => {
                            setTouched((prev) => ({ ...prev, email: true }));
                            validateSingleLoginField('email', email, password);
                          }}
                          placeholder={t.auth.emailPlaceholder}
                          className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-[#102536] focus:border-[#008278] ${
                            fieldErrors.email ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <InlineFieldError
                          id="login-email-error"
                          message={resolveLoginFieldError('email')}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="login-password"
                          className="block text-sm font-semibold text-[#102536]"
                        >
                          {t.auth.passwordLabel}
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            required
                            aria-required="true"
                            aria-invalid={Boolean(fieldErrors.password) || undefined}
                            aria-describedby={
                              fieldErrors.password ? 'login-password-error' : undefined
                            }
                            value={password}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setPassword(nextVal);
                              setAuthError(null);
                              if (fieldErrors.password || touched.password) {
                                validateSingleLoginField('password', email, nextVal);
                              }
                            }}
                            onBlur={() => {
                              setTouched((prev) => ({ ...prev, password: true }));
                              validateSingleLoginField('password', email, password);
                            }}
                            placeholder={t.auth.passwordPlaceholder}
                            className={`min-h-11 w-full rounded-lg border bg-white py-2.5 pl-3.5 pr-12 text-base text-[#102536] focus:border-[#008278] ${
                              fieldErrors.password ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={
                              showPassword ? t.auth.hidePasswordAria : t.auth.showPasswordAria
                            }
                            className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-md text-[#607080] hover:bg-[#F5F7FA] cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        <InlineFieldError
                          id="login-password-error"
                          message={resolveLoginFieldError('password')}
                        />
                      </div>
                    </div>

                    {resolvedAuthError && (
                      <ErrorAlert
                        message={resolvedAuthError}
                        locale={locale}
                        onDismiss={() => setAuthError(null)}
                      />
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {submitting && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{submitting ? t.auth.signingIn : t.nav.signIn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowRecoveryHelp((v) => !v)}
                        className="inline-flex min-h-11 items-center justify-center sm:justify-start gap-1.5 text-sm font-medium text-[#607080] hover:text-[#0D2942] cursor-pointer"
                      >
                        <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{t.auth.needHelpSigningIn}</span>
                      </button>
                    </div>

                    {showRecoveryHelp && (
                      <div className="sahara-dropdown-enter rounded-xl border border-[#DFE5EB] bg-[#F5F7FA] p-4 text-sm text-[#607080]">
                        <p className="font-semibold text-[#102536]">{t.auth.recoveryTitle}</p>
                        <p className="mt-1 leading-relaxed">{t.auth.recoveryBody}</p>
                      </div>
                    )}
                  </form>

                  {isDemoMode && (
                    <div className="border-t border-[#DFE5EB] pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                      <span className="text-[#607080]">{t.auth.justExploringPrompt}</span>
                      <button
                        type="button"
                        disabled={demoLoadingRole !== null}
                        onClick={() => handleDemoEntry(selectedRole)}
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-[#008278] hover:text-[#0D2942] hover:underline cursor-pointer"
                      >
                        <span>
                          {selectedRole === 'graduate'
                            ? t.auth.demoGradTitle
                            : selectedRole === 'cedec_admin'
                            ? t.auth.demoOfficerTitle
                            : t.auth.demoEmployerTitle}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Discreet Demo Account Access (opens the shared DemoRoleModal) */}
              <section
                aria-labelledby="signin-demo-heading"
                className="flex flex-col gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF8E6] text-[#B7791F]">
                    <PlayCircle className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="signin-demo-heading" className="text-sm font-bold text-[#0D2942] sm:text-base">
                      {t.demoModal.signInHeading}
                    </h2>
                    <p className="mt-0.5 text-xs sm:text-sm text-[#607080]">
                      {t.demoModal.signInDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDemoModal(selectedRole || undefined)}
                  className="sahara-btn-interactive inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] border border-[#008278] bg-[#E6F7F5] px-4 py-2.5 text-sm font-semibold text-[#0D2942] hover:bg-[#008278] hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.demoModal.signInBtn}</span>
                </button>
              </section>

              {!isDemoMode && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#BEECE8] bg-white p-4 text-xs text-[#607080]">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                    aria-hidden="true"
                  />
                  <span>{t.auth.persistentStorageNote}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
