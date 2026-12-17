import React, { useEffect, useRef, useState } from 'react';
import {
  BRAND_INTRO_IMAGE_SRC,
  MOTION_TIMINGS,
  markBrandIntroSeenInSession,
} from '../shared/motion';

interface BrandIntroOverlayProps {
  onRevealStart: () => void;
  onComplete: () => void;
}

type IntroStage = 'enter' | 'present' | 'exit';

/**
 * Full-screen cinematic first-visit branding screen using the official SaHARA
 * branding image as one intact asset on a matching pure white background.
 *
 * Stage 1 (0–0.3s): Smooth opacity fade-in and subtle 96% -> 100% scale reveal.
 * Stage 2 (0.3–1.0s): Centred brand presentation with subtle editorial clarity settle.
 * Stage 3 (1.0–1.4s): Branding gently fades while the white veil lifts upward to reveal
 *                     the homepage seamlessly underneath.
 */
export function BrandIntroOverlay({ onRevealStart, onComplete }: BrandIntroOverlayProps) {
  const [stage, setStage] = useState<IntroStage>('enter');
  const [imgError, setImgError] = useState(false);
  const completedRef = useRef(false);
  const revealTriggeredRef = useRef(false);

  useEffect(() => {
    // Mark immediately so language changes or quick navigations in this session never replay it
    markBrandIntroSeenInSession();

    const triggerReveal = () => {
      if (revealTriggeredRef.current) return;
      revealTriggeredRef.current = true;
      setStage('exit');
      onRevealStart();
    };

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (!revealTriggeredRef.current) {
        revealTriggeredRef.current = true;
        onRevealStart();
      }
      onComplete();
    };

    const tPresent = window.setTimeout(() => {
      setStage((prev) => (prev === 'enter' ? 'present' : prev));
    }, MOTION_TIMINGS.introStage1EndMs);

    const tExit = window.setTimeout(() => {
      triggerReveal();
    }, MOTION_TIMINGS.introStage2EndMs);

    const tDone = window.setTimeout(() => {
      finish();
    }, MOTION_TIMINGS.introTotalMs);

    // Safety fallback so overlay can never stay stuck under any browser throttling condition
    const tSafety = window.setTimeout(() => {
      finish();
    }, MOTION_TIMINGS.introSafetyTimeoutMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(tPresent);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
      window.clearTimeout(tSafety);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onRevealStart, onComplete]);

  const isExiting = stage === 'exit';

  return (
    <div
      data-testid="brand-intro-overlay"
      data-stage={stage}
      aria-hidden="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white sahara-intro-veil ${
        isExiting ? 'sahara-intro-veil-exit pointer-events-none' : ''
      }`}
    >
      <div
        className={`flex items-center justify-center px-6 py-8 sahara-intro-brand ${
          isExiting ? 'sahara-intro-brand-exit' : ''
        }`}
      >
        {!imgError ? (
          <img
            src={BRAND_INTRO_IMAGE_SRC}
            alt="SaHARA — Sabah Hiring & Alignment for Ready Academics · KiNaTECH Initiative"
            decoding="sync"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onError={() => {
              setImgError(true);
              if (!completedRef.current) {
                completedRef.current = true;
                onRevealStart();
                onComplete();
              }
            }}
            className="h-auto w-[min(84vw,480px)] max-h-[76vh] object-contain select-none"
          />
        ) : null}
      </div>
    </div>
  );
}
