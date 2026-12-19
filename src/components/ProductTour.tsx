import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Crosshair, Info, X } from 'lucide-react';
import { TRANSLATIONS, interpolate, type Locale } from '../shared/i18n';
import { prefersReducedMotionNow } from '../shared/motion';
import {
  computeTooltipPosition,
  resolveActiveTourSteps,
  type TooltipLayout,
  type ViewportRect,
} from '../shared/tour';
import type { UserRole } from '../shared/types';
import { LanguageToggle, SaharaLogoEmblem } from './SharedUI';

export interface TourNavigationRequest {
  tab?: string;
  subTab?: string;
}

export interface PortalTourState {
  role: UserRole;
  ready: boolean;
  activeTab: string;
  hasActiveModal: boolean;
  hasUnsavedChanges: boolean;
  navigate: (req: TourNavigationRequest) => void;
}

export interface ProductTourProps {
  role: UserRole;
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  open: boolean;
  activeTab?: string;
  hasUnsavedChanges?: boolean;
  onNavigateStep?: (req: TourNavigationRequest) => void;
  onSkip: () => void;
  onFinish: () => void;
  onClose: () => void;
}

const SPOTLIGHT_PADDING = 6;
const TARGET_POLL_INTERVAL_MS = 50;
const TARGET_POLL_MAX_ATTEMPTS = 10;

function findVisibleTourTarget(
  primaryTarget?: string,
  fallbackTarget?: string
): HTMLElement | null {
  const candidates = [primaryTarget, fallbackTarget].filter(Boolean) as string[];
  for (const attr of candidates) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${attr}"]`);
    for (const el of Array.from(nodes)) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
  }
  return null;
}

function clampHighlightRect(raw: DOMRect, vw: number, vh: number): ViewportRect {
  const top = Math.max(4, raw.top - SPOTLIGHT_PADDING);
  const left = Math.max(4, raw.left - SPOTLIGHT_PADDING);
  const right = Math.min(vw - 4, raw.right + SPOTLIGHT_PADDING);
  const bottom = Math.min(vh - 4, raw.bottom + SPOTLIGHT_PADDING);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return { top, left, right, bottom, width, height };
}

export function ProductTour({
  role,
  locale,
  onLocaleChange,
  open,
  activeTab,
  hasUnsavedChanges = false,
  onNavigateStep,
  onSkip,
  onFinish,
  onClose,
}: ProductTourProps) {
  const tour = TRANSLATIONS[locale].tour;
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const activeSteps = useMemo(() => resolveActiveTourSteps(role, excludedIds), [role, excludedIds]);

  const [idx, setIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<ViewportRect | null>(null);
  const [navPausedForUnsaved, setNavPausedForUnsaved] = useState(false);
  const [tooltipSize, setTooltipSize] = useState<{ width: number; height: number }>({
    width: 420,
    height: 300,
  });
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const targetElementRef = useRef<HTMLElement | null>(null);

  // Reset tour index & exclusions whenever opened or role changes
  useEffect(() => {
    if (open) {
      setExcludedIds(new Set());
      setIdx(0);
      setTargetRect(null);
      setNavPausedForUnsaved(false);
    }
  }, [open, role]);

  // Save triggering element and restore focus when tour closes
  useEffect(() => {
    if (open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const frame = window.requestAnimationFrame(() => {
        dialogRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    } else if (previousFocusRef.current) {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev.isConnected) {
        try {
          prev.focus();
        } catch {
          // Ignore focus restoration errors on detached elements
        }
      }
    }
  }, [open]);

  // Keep index within bounds if any optional steps were excluded
  const safeIdx = Math.min(idx, Math.max(0, activeSteps.length - 1));
  const currentStep = activeSteps[safeIdx];

  // Track viewport size for responsive tooltip placement
  useEffect(() => {
    if (!open) return;
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open]);

  // Measure tooltip panel height/width dynamically
  useLayoutEffect(() => {
    if (!open || !dialogRef.current) return;
    const measure = () => {
      if (!dialogRef.current) return;
      const rect = dialogRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setTooltipSize((prev) =>
          Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(dialogRef.current);
      return () => observer.disconnect();
    }
  }, [open, safeIdx, locale, navPausedForUnsaved]);

  const measureCurrentTarget = useCallback(() => {
    const el = targetElementRef.current;
    if (!el || !el.isConnected) {
      setTargetRect(null);
      return;
    }
    const raw = el.getBoundingClientRect();
    if (raw.width <= 0 || raw.height <= 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect(clampHighlightRect(raw, window.innerWidth, window.innerHeight));
  }, []);

  // Safe tab navigation + target resolution + scroll-into-view + live rect tracking
  useEffect(() => {
    if (!open || !currentStep) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let settleTimer: number | null = null;
    let finalSettleTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    targetElementRef.current = null;
    setTargetRect(null);
    setNavPausedForUnsaved(false);

    if (currentStep.kind === 'welcome' || (!currentStep.target && !currentStep.fallbackTarget)) {
      return;
    }

    // Protect unsaved user form edits: never auto-navigate away from a dirty tab
    const needsTabSwitch = Boolean(currentStep.tab && activeTab && currentStep.tab !== activeTab);
    if (needsTabSwitch && hasUnsavedChanges) {
      setNavPausedForUnsaved(true);
      return;
    }

    if (currentStep.tab && onNavigateStep) {
      onNavigateStep({ tab: currentStep.tab, subTab: currentStep.subTab });
    }

    let attempts = 0;

    const attachTracking = (el: HTMLElement) => {
      if (cancelled) return;
      targetElementRef.current = el;

      const reduced = prefersReducedMotionNow();
      const isMobile = window.innerWidth < 640;
      const rectBeforeScroll = el.getBoundingClientRect();
      const stickyTop = isMobile ? 76 : 24;
      const bottomClearance = isMobile ? Math.min(window.innerHeight * 0.48, 360) : 48;

      const needsScroll =
        rectBeforeScroll.top < stickyTop ||
        rectBeforeScroll.bottom > window.innerHeight - bottomClearance;

      if (needsScroll) {
        const targetScrollTop = Math.max(
          0,
          window.scrollY + rectBeforeScroll.top - (isMobile ? 84 : 112)
        );
        window.scrollTo({
          top: targetScrollTop,
          behavior: reduced ? 'auto' : 'smooth',
        });
      }

      const updateRect = () => {
        if (cancelled) return;
        measureCurrentTarget();
      };

      updateRect();
      settleTimer = window.setTimeout(updateRect, reduced ? 40 : 280);
      finalSettleTimer = window.setTimeout(updateRect, reduced ? 80 : 560);

      window.addEventListener('scroll', updateRect, true);
      window.addEventListener('resize', updateRect);
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(updateRect);
        resizeObserver.observe(el);
      }

      return () => {
        window.removeEventListener('scroll', updateRect, true);
        window.removeEventListener('resize', updateRect);
        resizeObserver?.disconnect();
      };
    };

    let detachTracking: (() => void) | undefined;

    const tryFindTarget = () => {
      if (cancelled) return;
      const el = findVisibleTourTarget(currentStep.target, currentStep.fallbackTarget);
      if (el) {
        detachTracking = attachTracking(el);
        return;
      }

      attempts += 1;
      if (attempts < TARGET_POLL_MAX_ATTEMPTS) {
        pollTimer = window.setTimeout(tryFindTarget, TARGET_POLL_INTERVAL_MS);
        return;
      }

      // Target unavailable after waiting: skip cleanly if configured, else show fallback card
      if (currentStep.skipIfMissing && activeSteps.length > 1) {
        setExcludedIds((prev) => {
          const next = new Set(prev);
          next.add(currentStep.id);
          return next;
        });
      } else {
        setTargetRect(null);
      }
    };

    // Wait one animation frame after navigation before probing the DOM
    const raf = window.requestAnimationFrame(tryFindTarget);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (finalSettleTimer !== null) window.clearTimeout(finalSettleTimer);
      detachTracking?.();
    };
  }, [
    open,
    currentStep,
    activeTab,
    hasUnsavedChanges,
    onNavigateStep,
    measureCurrentTarget,
    activeSteps.length,
  ]);

  // Keyboard navigation: Escape dismisses, Tab/Shift+Tab stays safely inside tour dialog
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || active === dialogRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !currentStep) return null;

  const stepCopy = tour.steps[currentStep.id];
  const isWelcome = currentStep.kind === 'welcome';
  const isFirst = safeIdx === 0;
  const isLast = safeIdx >= activeSteps.length - 1;
  const progressPct = Math.round(((safeIdx + 1) / Math.max(1, activeSteps.length)) * 100);

  const layout: TooltipLayout = computeTooltipPosition({
    targetRect: isWelcome ? null : targetRect,
    tooltipWidth: Math.min(tooltipSize.width || 420, Math.max(280, viewport.width - 32)),
    tooltipHeight: tooltipSize.height || 300,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    stickyTopOffset: viewport.width < 1024 ? 72 : 20,
    mobileBottomOffset: 16,
    margin: 16,
    gap: 14,
  });

  const panelPositionClass =
    layout.mode === 'bottom-sheet'
      ? 'sahara-sheet-panel fixed inset-x-3 bottom-3 z-[60] max-h-[70vh] overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-4 shadow-2xl'
      : layout.mode === 'anchored'
      ? 'sahara-dialog-panel fixed z-[60] max-h-[82vh] w-[min(430px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-5 shadow-2xl'
      : 'sahara-dialog-panel relative z-[60] max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DFE5EB] bg-white p-5 sm:p-6 shadow-2xl';

  const panelInlineStyle: React.CSSProperties | undefined =
    layout.mode === 'anchored' && layout.top !== undefined && layout.left !== undefined
      ? { top: layout.top, left: layout.left }
      : undefined;

  const cardBody = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={tour.dialogAria}
      aria-labelledby="product-tour-title"
      aria-describedby="product-tour-body"
      data-tour-dialog="true"
      data-tour-step={currentStep.id}
      data-tour-layout={layout.mode}
      className={`${panelPositionClass} focus:outline-none`}
      style={panelInlineStyle}
    >
      {/* Screen-reader polite announcement for step changes */}
      <span className="sr-only" aria-live="polite">
        {interpolate(tour.stepHeader, { current: safeIdx + 1, total: activeSteps.length })}:{' '}
        {stepCopy.title}
      </span>

      {/* Header Row: Brand, Step Indicator, Language Toggle, Close */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#008278]">
          <SaharaLogoEmblem size="xs" alt="" />
          <span className="truncate">
            {interpolate(isWelcome ? tour.welcomeHeader : tour.stepHeader, {
              current: safeIdx + 1,
              total: activeSteps.length,
            })}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
          <button
            type="button"
            onClick={onClose}
            aria-label={tour.closeAria}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#607080] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#0D2942] focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Compact Progress Bar */}
      <div
        role="progressbar"
        aria-label={tour.progressAria}
        aria-valuemin={1}
        aria-valuemax={activeSteps.length}
        aria-valuenow={safeIdx + 1}
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E6F7F5]"
      >
        <div
          className="h-full rounded-full bg-[#008278] transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Step Content */}
      <div key={`${currentStep.id}-${locale}`} className="sahara-page-enter mt-3.5">
        <h3
          id="product-tour-title"
          className="text-lg sm:text-xl font-bold leading-snug text-[#0D2942] break-words"
        >
          {stepCopy.title}
        </h3>
        <p
          id="product-tour-body"
          className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#425466] break-words"
        >
          {stepCopy.body}
        </p>

        {navPausedForUnsaved && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F2D388] bg-[#FFF8E6] p-3 text-xs leading-relaxed text-[#0D2942]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" aria-hidden="true" />
            <span>{tour.unsavedNavPausedNote}</span>
          </div>
        )}

        <div className="mt-3.5 rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-3 text-xs sm:text-sm leading-relaxed text-[#0D2942]">
          <strong>{tour.helpfulNote}</strong> {stepCopy.tip}
        </div>
      </div>

      {/* Footer Navigation Controls */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DFE5EB] pt-3.5">
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-[#607080] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#102536] focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
        >
          {tour.skipTour}
        </button>

        <div className="flex items-center gap-2">
          {!isFirst && (
            <button
              type="button"
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="sahara-btn-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#DFE5EB] bg-white px-3.5 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tour.previous}</span>
            </button>
          )}
          {!isLast ? (
            <button
              type="button"
              onClick={() => setIdx((i) => Math.min(activeSteps.length - 1, i + 1))}
              className="sahara-btn-interactive inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#008278] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006B63] focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
            >
              <span>{tour.next}</span>
              <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinish}
              className="sahara-btn-interactive inline-flex min-h-11 items-center rounded-lg bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] focus-visible:outline-2 focus-visible:outline-[#00A99D] cursor-pointer"
            >
              {tour.finishTour}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  // Spotlight Mode (Target element highlighted cleanly with viewport-bounded SVG mask scrim)
  const overlayNode =
    !isWelcome && targetRect && targetRect.width > 0 && targetRect.height > 0 ? (
      <div className="no-print" data-tour-overlay="spotlight">
        {/* Click shield + viewport-bounded dim scrim with rounded spotlight cutout */}
        <svg
          className="fixed inset-0 z-50 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <mask id="sahara-tour-spotlight-mask">
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={Math.max(0, targetRect.width)}
                height={Math.max(0, targetRect.height)}
                rx="14"
                ry="14"
                fill="black"
              />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(8, 31, 51, 0.56)"
            mask="url(#sahara-tour-spotlight-mask)"
          />
        </svg>

        {/* Crisp highlight border ring and non-color-only label */}
        <div
          aria-hidden="true"
          data-tour-highlight="true"
          className="pointer-events-none fixed z-[55] rounded-[14px] border-2 border-[#00A99D] transition-all duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 4px rgba(255, 183, 3, 0.72)',
          }}
        >
          <span className="inline-flex items-center gap-1 rounded-md border border-[#00A99D]/80 bg-[#0D2942] px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm -translate-y-1/2 translate-x-2">
            <Crosshair className="h-3 w-3 text-[#FFB703]" aria-hidden="true" />
            <span>{tour.highlightedBadge}</span>
          </span>
        </div>

        {cardBody}
      </div>
    ) : (
      /* Centered Modal Mode (Welcome step or graceful fallback when target is unavailable) */
      <div
        className="no-print sahara-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#081F33]/55 p-4 backdrop-blur-[1px]"
        data-tour-overlay="centered"
      >
        {cardBody}
      </div>
    );

  if (typeof document === 'undefined') return overlayNode;
  return createPortal(overlayNode, document.body);
}
