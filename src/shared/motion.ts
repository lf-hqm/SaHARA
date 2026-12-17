export const SPLASH_SESSION_KEY = 'sahara_intro_seen_v1';

export const BRAND_INTRO_IMAGE_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-15_at_22.52.10_220ab533.jpeg';

export const MOTION_TIMINGS = {
  hoverMs: 150,
  buttonMs: 180,
  dialogMs: 210,
  pageMs: 200,
  scrollRevealMs: 560,
  imageRevealMs: 640,
  heroEntranceMs: 720,
  staggerMs: 80,
  introStage1EndMs: 300,
  introStage2EndMs: 1000,
  introTotalMs: 1400,
  introSafetyTimeoutMs: 1550,
} as const;

export const MOTION_EASINGS = {
  reveal: 'cubic-bezier(0.22, 1, 0.36, 1)',
  interact: 'cubic-bezier(0.4, 0, 0.2, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
} as const;

export interface BrandIntroEligibilityInput {
  hasSeenInSession: boolean;
  prefersReducedMotion: boolean;
  isAutostart: boolean;
  isAuthenticated: boolean;
}

/**
 * Determines whether the first-visit cinematic branding introduction should play.
 * Strictly plays once per browser session on first public landing visit only.
 */
export function shouldPlayBrandIntro(input: BrandIntroEligibilityInput): boolean {
  if (input.hasSeenInSession) return false;
  if (input.prefersReducedMotion) return false;
  if (input.isAutostart) return false;
  if (input.isAuthenticated) return false;
  return true;
}

export function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function hasSeenBrandIntroInSession(storage?: Pick<Storage, 'getItem'> | null): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;
  if (!target) return false;
  try {
    return target.getItem(SPLASH_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markBrandIntroSeenInSession(storage?: Pick<Storage, 'setItem'> | null): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;
  if (!target) return;
  try {
    target.setItem(SPLASH_SESSION_KEY, '1');
  } catch {
    // Ignore storage write errors in restricted privacy contexts
  }
}

/**
 * Lightweight, restrained hero photography parallax offset (GPU translateY in px).
 * Automatically disabled on mobile/tablet (< 1024px) and when reduced motion is enabled.
 */
export function computeHeroParallaxOffset(
  scrollY: number,
  viewportWidth: number,
  prefersReducedMotion: boolean
): number {
  if (prefersReducedMotion) return 0;
  if (viewportWidth < 1024) return 0;
  if (!Number.isFinite(scrollY) || scrollY <= 0) return 0;
  return Math.min(28, Math.round(scrollY * 0.08 * 10) / 10);
}
