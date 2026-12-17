import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  GraduationCap,
  Info,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { REFERRAL_PIPELINE_STEPS } from '../shared/logic';
import type { CompanyVerificationStatus, ReferralStatus, UserRole } from '../shared/types';
import {
  TRANSLATIONS,
  getEmploymentStatusLabel,
  getReferralStatusLabel,
  getStorageLabel,
  interpolate,
  type Locale,
} from '../shared/i18n';

export const SAHARA_LOGO_SRC = '/assets/sahara-logo-transparent.png';
export const SAHARA_LOGO_FALLBACK_SRC = '/assets/aistudio/image_42c712e0.png';

export function LanguageToggle({
  locale,
  onLocaleChange,
  variant = 'light',
  compact = false,
  className = '',
}: {
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}) {
  const t = TRANSLATIONS[locale].languageSelector;
  const isDark = variant === 'dark';

  return (
    <div
      role="group"
      aria-label={t.ariaLabel}
      className={`inline-flex items-center rounded-[10px] border p-0.5 shrink-0 ${
        isDark
          ? 'border-[#173B56] bg-[#081F33]'
          : 'border-[#DFE5EB] bg-[#F5F7FA]'
      } ${className}`}
    >
      <Globe
        className={`shrink-0 ${
          compact ? 'ml-1.5 mr-1 h-3.5 w-3.5' : 'ml-2 mr-1.5 h-3.5 w-3.5'
        } ${isDark ? 'text-[#7BE3DA]' : 'text-[#008278]'}`}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => onLocaleChange('en')}
        aria-pressed={locale === 'en'}
        aria-label={t.switchToEnglish}
        className={`rounded-lg font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00A99D] ${
          compact ? 'min-h-9 px-2 py-1 text-xs' : 'min-h-9 px-2.5 py-1.5 text-xs'
        } ${
          locale === 'en'
            ? 'bg-[#008278] text-white shadow-2xs'
            : isDark
            ? 'text-[#D6E3EE] hover:text-white'
            : 'text-[#425466] hover:text-[#0D2942]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => onLocaleChange('bm')}
        aria-pressed={locale === 'bm'}
        aria-label={t.switchToBm}
        className={`rounded-lg font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00A99D] ${
          compact ? 'min-h-9 px-2 py-1 text-xs' : 'min-h-9 px-2.5 py-1.5 text-xs'
        } ${
          locale === 'bm'
            ? 'bg-[#008278] text-white shadow-2xs'
            : isDark
            ? 'text-[#D6E3EE] hover:text-white'
            : 'text-[#425466] hover:text-[#0D2942]'
        }`}
      >
        BM
      </button>
    </div>
  );
}

export function SaharaLogoEmblem({
  size = 'md',
  className = '',
  alt,
  locale = 'en',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
  locale?: Locale;
}) {
  const [src, setSrc] = useState(SAHARA_LOGO_SRC);
  const resolvedAlt = alt === undefined ? TRANSLATIONS[locale].brandLogoAlt : alt;
  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6'
      : size === 'sm'
      ? 'h-8 w-8'
      : size === 'md'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-11 w-11'
      : 'h-14 w-14';

  return (
    <img
      src={src}
      alt={resolvedAlt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (src !== SAHARA_LOGO_FALLBACK_SRC) {
          setSrc(SAHARA_LOGO_FALLBACK_SRC);
        }
      }}
      className={`${sizeClass} aspect-square shrink-0 object-contain select-none ${className}`}
    />
  );
}

export function SaharaBrandMark({
  onClick,
  size = 'md',
  showSubtitle = false,
  variant = 'light',
  locale = 'en',
}: {
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  variant?: 'light' | 'dark';
  locale?: Locale;
}) {
  const t = TRANSLATIONS[locale];
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const isDark = variant === 'dark';

  const content = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {isDark ? (
        <span className="inline-flex items-center justify-center rounded-xl bg-white p-1 shadow-xs">
          <SaharaLogoEmblem size={size} alt="" />
        </span>
      ) : (
        <SaharaLogoEmblem size={size} alt="" />
      )}
      <span className="inline-flex flex-col text-left leading-none">
        <span
          className={`${textSize} font-bold tracking-tight ${
            isDark ? 'text-white' : 'text-[#0D2942]'
          }`}
        >
          SaHARA
        </span>
        {showSubtitle && (
          <span
            className={`mt-0.5 text-[11px] font-semibold tracking-wide ${
              isDark ? 'text-[#7BE3DA]' : 'text-[#008278]'
            }`}
          >
            {t.brandSubtitle}
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-h-10 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
        aria-label={t.brandHomeAria}
      >
        {content}
      </button>
    );
  }
  return content;
}

export function DemoModeBanner({
  locale,
  compact = false,
  currentRole,
  onSwitchDemoRole,
  onResetDemo,
  onExitDemo,
  demoBusy = false,
  demoNotice = '',
  onDismissDemoNotice,
}: {
  locale: Locale;
  compact?: boolean;
  currentRole?: UserRole;
  onSwitchDemoRole?: (role: UserRole) => void;
  onResetDemo?: () => void;
  onExitDemo?: () => void;
  demoBusy?: boolean;
  demoNotice?: string;
  onDismissDemoNotice?: () => void;
}) {
  const t = TRANSLATIONS[locale];
  const bar = t.demoBar;
  const dm = t.demoModal;
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!roleMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRoleMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [roleMenuOpen]);

  const roleOptions: Array<{
    role: UserRole;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { role: 'graduate', label: dm.gradTitle, icon: GraduationCap },
    { role: 'cedec_admin', label: dm.officerTitle, icon: Users },
    { role: 'employer', label: dm.employerTitle, icon: Building2 },
  ];

  const hasControls = Boolean(onSwitchDemoRole || onResetDemo || onExitDemo);

  return (
    <div
      role="region"
      aria-label={t.auth.demoBannerTitle}
      className="no-print border-b border-[#F3D891] bg-[#FFF8E6] text-[#102536]"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2 text-xs sm:text-sm min-w-0">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]"
            aria-hidden="true"
          />
          <p className="leading-snug text-[#0D2942]">
            {compact ? t.auth.demoBannerTitle : bar.bannerText}
          </p>
        </div>

        {hasControls && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSwitchDemoRole && (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  disabled={demoBusy}
                  aria-haspopup="menu"
                  aria-expanded={roleMenuOpen}
                  onClick={() => setRoleMenuOpen((v) => !v)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E6C56B] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0D2942] shadow-2xs transition-colors hover:border-[#008278] hover:bg-[#E6F7F5] disabled:opacity-60 cursor-pointer"
                >
                  {demoBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#008278]" aria-hidden="true" />
                  ) : (
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[#008278]" aria-hidden="true" />
                  )}
                  <span>{bar.switchRole}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#607080] transition-transform duration-150 ${
                      roleMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {roleMenuOpen && (
                  <div
                    role="menu"
                    aria-label={bar.switchRole}
                    className="sahara-dropdown-enter absolute left-0 lg:left-auto lg:right-0 z-40 mt-1.5 w-56 rounded-xl border border-[#DFE5EB] bg-white p-1.5 shadow-lg"
                  >
                    {roleOptions.map((opt) => {
                      const Icon = opt.icon;
                      const isCurrent = currentRole === opt.role;
                      return (
                        <button
                          key={opt.role}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isCurrent}
                          disabled={demoBusy}
                          onClick={() => {
                            setRoleMenuOpen(false);
                            if (!isCurrent) {
                              onSwitchDemoRole(opt.role);
                            }
                          }}
                          className={`flex w-full min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-[#E6F7F5] text-[#0D2942]'
                              : 'text-[#425466] hover:bg-[#F5F7FA] hover:text-[#0D2942]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isCurrent ? 'text-[#008278]' : 'text-[#607080]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                          </span>
                          {isCurrent && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#008278]" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {onResetDemo && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={onResetDemo}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E6C56B] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0D2942] shadow-2xs transition-colors hover:border-[#008278] hover:bg-[#E6F7F5] disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#008278]" aria-hidden="true" />
                <span>{demoBusy ? bar.resetting : bar.resetData}</span>
              </button>
            )}

            {onExitDemo && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={onExitDemo}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0D2942]/20 bg-[#0D2942] px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#173B56] disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{bar.exitDemo}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {demoNotice && (
        <div
          role="status"
          className="border-t border-[#F3D891]/70 bg-[#E6F7F5] px-4 py-2 text-xs text-[#0D2942] sm:px-6"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16835D]" aria-hidden="true" />
              <span>{demoNotice}</span>
            </span>
            {onDismissDemoNotice && (
              <button
                type="button"
                onClick={onDismissDemoNotice}
                aria-label={t.sharedUi.closeConfirmAria}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#0D2942] hover:bg-[#BEECE8] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function StorageStatusNote({
  isDemoMode,
  storageLabel,
  locale = 'en',
}: {
  isDemoMode: boolean;
  storageLabel?: string;
  locale?: Locale;
}) {
  const displayLabel = getStorageLabel(isDemoMode, locale) || storageLabel || '';
  return (
    <div className="flex items-center gap-2 text-xs text-[#607080]">
      {isDemoMode ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B7791F]" aria-hidden="true" />
      ) : (
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#008278]" aria-hidden="true" />
      )}
      <span>{displayLabel}</span>
    </div>
  );
}

export function VerificationStatusLabel({
  status,
  loiReference,
  locale = 'en',
}: {
  status: CompanyVerificationStatus;
  loiReference?: string;
  locale?: Locale;
}) {
  const s = TRANSLATIONS[locale].sharedUi;
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#16835D]">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {s.verifiedLabel}
          {loiReference ? ` · ${loiReference}` : ''}
        </span>
      </span>
    );
  }
  if (status === 'revoked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C24141]">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{s.revokedLabel}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B7791F]">
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{s.pendingReviewLabel}</span>
    </span>
  );
}

export function EmploymentStatusLabel({
  status,
  locale = 'en',
}: {
  status: string;
  locale?: Locale;
}) {
  const s = TRANSLATIONS[locale].sharedUi;
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B7791F]">
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{s.statusUnconfirmed}</span>
      </span>
    );
  }
  const colorClass =
    status === 'Working in Field'
      ? 'text-[#16835D]'
      : status === 'Self-Employed / Freelance / Gig Work'
      ? 'text-[#008278]'
      : status === 'Looking for STEM/TVET Job'
      ? 'text-[#0D2942]'
      : status === 'Working Outside Field'
      ? 'text-[#B7791F]'
      : 'text-[#607080]';

  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${colorClass}`}>
      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{getEmploymentStatusLabel(status, locale)}</span>
    </span>
  );
}

export function ReferralTimeline({
  status,
  locale = 'en',
}: {
  status: ReferralStatus;
  locale?: Locale;
}) {
  const s = TRANSLATIONS[locale].sharedUi;
  const isDeclined = status === 'Declined';
  const currentIdx = REFERRAL_PIPELINE_STEPS.indexOf(status);

  return (
    <div className="space-y-3">
      <ol
        aria-label={s.referralStagesAria}
        className="grid grid-cols-1 gap-2 sm:grid-cols-5"
      >
        {REFERRAL_PIPELINE_STEPS.map((step, idx) => {
          const isReached = !isDeclined && currentIdx >= idx;
          const isCurrent = !isDeclined && currentIdx === idx;
          return (
            <li
              key={step}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs transition-all duration-200 ${
                isCurrent
                  ? 'border-[#008278] bg-[#E6F7F5] font-semibold text-[#0D2942]'
                  : isReached
                  ? 'border-[#BEECE8] bg-[#F5F7FA] font-medium text-[#008278]'
                  : 'border-[#DFE5EB] bg-white text-[#607080]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                  isCurrent
                    ? 'bg-[#008278] text-white'
                    : isReached
                    ? 'bg-[#0D2942] text-white'
                    : 'border border-[#CBD5E1] text-[#607080]'
                }`}
                aria-hidden="true"
              >
                {isReached ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span className="leading-tight">{getReferralStatusLabel(step, locale)}</span>
            </li>
          );
        })}
      </ol>

      {isDeclined && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#C24141]"
        >
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {s.declinedNoticePrefix} <strong>{s.declinedWord}</strong>
            {s.declinedNoticeSuffix}
          </span>
        </div>
      )}
    </div>
  );
}

export function SkillTagInput({
  id,
  label,
  helperText,
  tags,
  onChange,
  suggestions = [],
  placeholder,
  locale = 'en',
}: {
  id: string;
  label: string;
  helperText?: string;
  tags: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  locale?: Locale;
}) {
  const s = TRANSLATIONS[locale].sharedUi;
  const resolvedPlaceholder = placeholder || s.skillPlaceholder;
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...tags, cleaned]);
    setDraft('');
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  const remainingSuggestions = suggestions.filter(
    (item) => !tags.some((t) => t.toLowerCase() === item.toLowerCase())
  );

  return (
    <div className="space-y-2.5">
      <div>
        <label htmlFor={id} className="block text-sm font-semibold text-[#102536]">
          {label}
        </label>
        {helperText && <p className="mt-1 text-sm text-[#607080]">{helperText}</p>}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag(draft);
            }
          }}
          placeholder={resolvedPlaceholder}
          className="min-h-11 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base text-[#102536] placeholder:text-slate-400 focus:border-[#008278]"
        />
        <button
          type="button"
          onClick={() => addTag(draft)}
          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-[#008278] bg-[#E6F7F5] px-4 py-2 text-sm font-semibold text-[#0D2942] hover:bg-[#BEECE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4 text-[#008278]" aria-hidden="true" />
          <span>{s.addSkillBtn}</span>
        </button>
      </div>

      {tags.length > 0 && (
        <div
          className="flex flex-wrap gap-2 pt-1"
          role="list"
          aria-label={interpolate(s.selectedSkillsAria, { label })}
        >
          {tags.map((tag) => (
            <span
              key={tag}
              role="listitem"
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#008278]/30 bg-[#E6F7F5] pl-3 pr-1.5 py-1 text-sm font-medium text-[#0D2942]"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={interpolate(s.removeSkillAria, { tag })}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#008278] hover:bg-[#0D2942] hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {remainingSuggestions.length > 0 && (
        <div className="pt-1">
          <p className="mb-2 text-xs font-medium text-[#607080]">{s.skillSuggestionsHint}</p>
          <div className="flex flex-wrap gap-2">
            {remainingSuggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => addTag(item)}
                className="inline-flex min-h-10 sm:min-h-8 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-3 py-1.5 text-xs font-medium text-[#102536] hover:border-[#008278] hover:bg-[#E6F7F5] hover:text-[#0D2942] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[#008278]" aria-hidden="true" />
                <span>{item}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ErrorAlert({
  message,
  onRetry,
  onDismiss,
  locale = 'en',
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  locale?: Locale;
}) {
  if (!message) return null;
  const t = TRANSLATIONS[locale];
  return (
    <div
      role="alert"
      className="sahara-banner-enter flex flex-wrap items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#A62E2E]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C24141]" aria-hidden="true" />
        <p className="leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-100 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.retry}</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.sharedUi.dismissMessageAria}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#C24141] hover:bg-red-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function SuccessBanner({
  message,
  onDismiss,
  locale = 'en',
}: {
  message: string;
  onDismiss?: () => void;
  locale?: Locale;
}) {
  if (!message) return null;
  const s = TRANSLATIONS[locale].sharedUi;
  return (
    <div
      role="status"
      className="sahara-banner-enter flex items-start justify-between gap-3 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-4 text-sm text-[#0D2942]"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16835D]" aria-hidden="true" />
        <p className="font-medium leading-relaxed break-words">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={s.closeConfirmAria}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#0D2942] hover:bg-[#BEECE8] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function TermHint({ term, explanation }: { term: string; explanation: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-[#BEECE8] bg-[#F5F7FA] px-3 py-2 text-xs text-[#607080]">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#008278]" aria-hidden="true" />
      <p>
        <strong className="font-semibold text-[#102536]">{term}:</strong> {explanation}
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white px-6 py-12 text-center shadow-2xs">
      <h3 className="text-lg font-semibold text-[#102536]">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#607080]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'primary',
  busy = false,
  onConfirm,
  onCancel,
  children,
  locale = 'en',
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
  locale?: Locale;
}) {
  const t = TRANSLATIONS[locale];
  const resolvedCancel = cancelLabel || t.common.cancel;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#081F33]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="sahara-dialog-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-dialog-title" className="text-lg font-bold text-[#0D2942]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label={t.sharedUi.closeDialogAria}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] transition-colors duration-150 hover:bg-[#F5F7FA] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[#607080]">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="sahara-btn-interactive min-h-11 w-full sm:w-auto rounded-lg border border-[#DFE5EB] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`sahara-btn-interactive min-h-11 w-full sm:w-auto rounded-lg px-5 py-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-60 ${
              variant === 'danger'
                ? 'bg-[#C24141] hover:bg-[#A63333]'
                : 'bg-[#008278] hover:bg-[#006B63]'
            }`}
          >
            {busy ? t.sharedUi.pleaseWait : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoadingPanel({
  label,
  locale = 'en',
}: {
  label?: string;
  locale?: Locale;
}) {
  const resolvedLabel = label || TRANSLATIONS[locale].sharedUi.loadingRecords;
  return (
    <div
      className="space-y-4 rounded-2xl border border-[#DFE5EB] bg-white p-6"
      aria-busy="true"
    >
      <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-xl bg-[#F5F7FA]" />
        <div className="h-24 animate-pulse rounded-xl bg-[#F5F7FA]" />
        <div className="h-24 animate-pulse rounded-xl bg-[#F5F7FA]" />
      </div>
      <p className="text-sm text-[#607080]">{resolvedLabel}</p>
    </div>
  );
}
