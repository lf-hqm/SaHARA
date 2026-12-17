import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAND_INTRO_IMAGE_SRC,
  MOTION_EASINGS,
  MOTION_TIMINGS,
  SPLASH_SESSION_KEY,
  computeHeroParallaxOffset,
  hasSeenBrandIntroInSession,
  markBrandIntroSeenInSession,
  shouldPlayBrandIntro,
} from './motion';

test('shouldPlayBrandIntro plays only on first public visit without reduced motion or autostart', () => {
  assert.equal(
    shouldPlayBrandIntro({
      hasSeenInSession: false,
      prefersReducedMotion: false,
      isAutostart: false,
      isAuthenticated: false,
    }),
    true
  );

  // Never replay once seen in session (e.g., language switch, navigation, sign-out)
  assert.equal(
    shouldPlayBrandIntro({
      hasSeenInSession: true,
      prefersReducedMotion: false,
      isAutostart: false,
      isAuthenticated: false,
    }),
    false
  );

  // Skip completely for reduced-motion users
  assert.equal(
    shouldPlayBrandIntro({
      hasSeenInSession: false,
      prefersReducedMotion: true,
      isAutostart: false,
      isAuthenticated: false,
    }),
    false
  );

  // Skip for autostart or already authenticated users entering directly into a portal
  assert.equal(
    shouldPlayBrandIntro({
      hasSeenInSession: false,
      prefersReducedMotion: false,
      isAutostart: true,
      isAuthenticated: false,
    }),
    false
  );
  assert.equal(
    shouldPlayBrandIntro({
      hasSeenInSession: false,
      prefersReducedMotion: false,
      isAutostart: false,
      isAuthenticated: true,
    }),
    false
  );
});

test('session storage helpers mark and read splash intro state cleanly', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.equal(hasSeenBrandIntroInSession(mockStorage), false);
  markBrandIntroSeenInSession(mockStorage);
  assert.equal(store.get(SPLASH_SESSION_KEY), '1');
  assert.equal(hasSeenBrandIntroInSession(mockStorage), true);
});

test('computeHeroParallaxOffset is disabled on mobile and reduced motion and gently clamped on desktop', () => {
  assert.equal(computeHeroParallaxOffset(200, 390, false), 0);
  assert.equal(computeHeroParallaxOffset(200, 768, false), 0);
  assert.equal(computeHeroParallaxOffset(200, 1440, true), 0);
  assert.equal(computeHeroParallaxOffset(-50, 1440, false), 0);

  const mid = computeHeroParallaxOffset(150, 1440, false);
  assert.ok(mid > 0 && mid <= 28);
  assert.equal(computeHeroParallaxOffset(1200, 1440, false), 28);
});

test('motion design tokens align with corporate timing and easing specifications', () => {
  assert.equal(
    BRAND_INTRO_IMAGE_SRC,
    '/assets/aistudio/WhatsApp_Image_2026-12-15_at_22.52.10_220ab533.jpeg'
  );
  assert.equal(MOTION_EASINGS.reveal, 'cubic-bezier(0.22, 1, 0.36, 1)');
  assert.equal(MOTION_EASINGS.interact, 'cubic-bezier(0.4, 0, 0.2, 1)');
  assert.equal(MOTION_EASINGS.exit, 'cubic-bezier(0.4, 0, 1, 1)');
  assert.equal(MOTION_TIMINGS.introStage1EndMs, 300);
  assert.equal(MOTION_TIMINGS.introStage2EndMs, 1000);
  assert.equal(MOTION_TIMINGS.introTotalMs, 1400);
  assert.ok(MOTION_TIMINGS.scrollRevealMs >= 400 && MOTION_TIMINGS.scrollRevealMs <= 700);
  assert.ok(MOTION_TIMINGS.staggerMs >= 60 && MOTION_TIMINGS.staggerMs <= 100);
});
