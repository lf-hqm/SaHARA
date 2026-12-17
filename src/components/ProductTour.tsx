import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { TRANSLATIONS, interpolate, type Locale } from '../shared/i18n';
import type { UserRole } from '../shared/types';
import { SaharaLogoEmblem } from './SharedUI';

export function ProductTour({
  role,
  locale,
  open,
  onClose,
}: {
  role: UserRole;
  locale: Locale;
  open: boolean;
  onClose: () => void;
}) {
  const tour = TRANSLATIONS[locale].tour;
  const steps = tour[role];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (open) setIdx(0);
  }, [open, role]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const current = steps[idx];

  return (
    <div
      className="sahara-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#081F33]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-tour-title"
    >
      <div className="sahara-dialog-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#008278]">
            <SaharaLogoEmblem size="xs" alt="" />
            <span>
              {interpolate(tour.stepHeader, { current: idx + 1, total: steps.length })}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tour.closeAria}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] transition-colors duration-150 hover:bg-[#F5F7FA] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div key={idx} className="sahara-page-enter">
          <h3 id="product-tour-title" className="mt-3 text-lg sm:text-xl font-bold text-[#0D2942]">
            {current.title}
          </h3>
          <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#607080]">{current.body}</p>

          <div className="mt-4 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-3.5 text-sm text-[#0D2942]">
            <strong>{tour.helpfulNote}</strong> {current.tip}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#607080] transition-colors duration-150 hover:text-[#102536] cursor-pointer"
          >
            {tour.skipTour}
          </button>

          <div className="flex items-center gap-2">
            {idx > 0 && (
              <button
                type="button"
                onClick={() => setIdx((i) => i - 1)}
                className="sahara-btn-interactive inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#DFE5EB] bg-white px-3.5 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{tour.previous}</span>
              </button>
            )}
            {idx < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setIdx((i) => i + 1)}
                className="sahara-btn-interactive inline-flex min-h-11 items-center gap-1 rounded-lg bg-[#008278] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
              >
                <span>{tour.next}</span>
                <ArrowRight className="sahara-icon-shift h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="sahara-btn-interactive inline-flex min-h-11 items-center rounded-lg bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
              >
                {tour.finishTour}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
