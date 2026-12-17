import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  GraduationCap,
  Loader2,
  PlayCircle,
  Users,
  X,
} from 'lucide-react';
import { api, ApiError, type AuthResponse } from '../lib/apiClient';
import { TRANSLATIONS, localizeErrorMessage, type Locale } from '../shared/i18n';
import type { UserRole } from '../shared/types';
import { ErrorAlert, SaharaLogoEmblem } from './SharedUI';

interface DemoRoleModalProps {
  open: boolean;
  locale: Locale;
  initialRole?: UserRole;
  onClose: () => void;
  onAuthenticated: (auth: AuthResponse) => void;
}

const DEMO_ROLES_ORDER: UserRole[] = ['graduate', 'cedec_admin', 'employer'];

export function DemoRoleModal({
  open,
  locale,
  initialRole = 'graduate',
  onClose,
  onAuthenticated,
}: DemoRoleModalProps) {
  const t = TRANSLATIONS[locale];
  const dm = t.demoModal;

  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Sync initialRole when modal opens and clear stale errors
  useEffect(() => {
    if (open) {
      setSelectedRole(initialRole || 'graduate');
      setError('');
      setLaunching(false);
    }
  }, [open, initialRole]);

  // Manage keyboard Escape-to-close, body scroll lock, and accessible focus restore
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const activeRadio = dialogRef.current?.querySelector<HTMLButtonElement>(
        '[role="radio"][aria-checked="true"]'
      );
      if (activeRadio) {
        activeRadio.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !launching) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open, launching, onClose]);

  if (!open) return null;

  const roleCards: Array<{
    role: UserRole;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      role: 'graduate',
      title: dm.gradTitle,
      desc: dm.gradDesc,
      icon: GraduationCap,
    },
    {
      role: 'cedec_admin',
      title: dm.officerTitle,
      desc: dm.officerDesc,
      icon: Users,
    },
    {
      role: 'employer',
      title: dm.employerTitle,
      desc: dm.employerDesc,
      icon: Building2,
    },
  ];

  const launchLabel =
    selectedRole === 'graduate'
      ? dm.launchGrad
      : selectedRole === 'cedec_admin'
      ? dm.launchOfficer
      : dm.launchEmployer;

  const handleRadioKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (idx + 1) % DEMO_ROLES_ORDER.length;
      setSelectedRole(DEMO_ROLES_ORDER[nextIdx]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (idx - 1 + DEMO_ROLES_ORDER.length) % DEMO_ROLES_ORDER.length;
      setSelectedRole(DEMO_ROLES_ORDER[prevIdx]);
    }
  };

  const handleLaunchDemo = async () => {
    setError('');
    setLaunching(true);
    try {
      const authRes = await api.enterDemo(selectedRole, { fresh: true });
      onClose();
      onAuthenticated(authRes);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, locale)
          : t.auth.errDemoFailed
      );
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div
      className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#081F33]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-role-modal-title"
      aria-describedby="demo-role-modal-subtitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !launching) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="sahara-dialog-panel max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-5 shadow-2xl sm:p-7"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <SaharaLogoEmblem size="md" locale={locale} />
            <div>
              <h2
                id="demo-role-modal-title"
                className="text-xl font-bold tracking-tight text-[#0D2942] sm:text-2xl"
              >
                {dm.title}
              </h2>
              <p
                id="demo-role-modal-subtitle"
                className="mt-0.5 text-sm text-[#607080] sm:text-base"
              >
                {dm.subtitle}
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            disabled={launching}
            onClick={onClose}
            aria-label={dm.closeAria}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#0D2942] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="mt-4">
            <ErrorAlert message={error} locale={locale} onDismiss={() => setError('')} />
          </div>
        )}

        {/* Three Selectable Demo Role Cards */}
        <div
          role="radiogroup"
          aria-labelledby="demo-role-modal-title"
          className="mt-6 grid gap-3.5 sm:grid-cols-3"
        >
          {roleCards.map((card, idx) => {
            const Icon = card.icon;
            const isSelected = selectedRole === card.role;
            return (
              <button
                key={card.role}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={launching}
                onClick={() => setSelectedRole(card.role)}
                onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                className={`sahara-card-interactive relative flex flex-col items-start rounded-xl border-2 p-4 text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00A99D] ${
                  isSelected
                    ? 'border-[#008278] bg-[#E6F7F5] shadow-xs'
                    : 'border-[#DFE5EB] bg-white hover:border-[#00A99D] hover:bg-[#F5F7FA]/60'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#008278] text-white'
                        : 'bg-[#F5F7FA] text-[#0D2942]'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#008278] bg-[#008278] text-white'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                </div>

                <span className="mt-3.5 text-base font-bold text-[#0D2942] leading-snug">
                  {card.title}
                </span>
                <span className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#607080]">
                  {card.desc}
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary Launch CTA & Footer Note */}
        <div className="mt-6 space-y-3 border-t border-[#DFE5EB] pt-5">
          <button
            type="button"
            disabled={launching}
            onClick={handleLaunchDemo}
            className="sahara-btn-interactive inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-6 py-3 text-base font-semibold text-white shadow-xs hover:bg-[#006B63] disabled:opacity-65 cursor-pointer"
          >
            {launching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span>{dm.launching}</span>
              </>
            ) : (
              <>
                <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{launchLabel}</span>
                <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>

          <p className="text-center text-xs text-[#607080]">{dm.footerNote}</p>
        </div>
      </div>
    </div>
  );
}
