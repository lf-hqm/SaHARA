import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS } from './i18n';
import {
  TOUR_PREFERENCE_VERSION,
  TOUR_STEPS_BY_ROLE,
  buildTourStorageKey,
  clearDemoWorkspaceEpoch,
  computeTooltipPosition,
  getOrCreateDemoWorkspaceEpoch,
  readTourPreference,
  resetDemoWorkspaceEpoch,
  resolveActiveTourSteps,
  sanitizeOpaqueStorageId,
  shouldAutoStartTour,
  writeTourPreference,
  type StorageLike,
} from './tour';
import type { UserRole } from './types';

function createMockStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('SecurityError: storage blocked');
    },
    setItem: () => {
      throw new Error('QuotaExceededError: storage blocked');
    },
    removeItem: () => {
      throw new Error('SecurityError: storage blocked');
    },
  };
}

test('All three roles have valid tour step definitions with 100% EN and BM copy coverage', () => {
  const roles: UserRole[] = ['graduate', 'cedec_admin', 'employer'];

  assert.equal(TOUR_STEPS_BY_ROLE.graduate.length, 8);
  assert.equal(TOUR_STEPS_BY_ROLE.cedec_admin.length, 9);
  assert.equal(TOUR_STEPS_BY_ROLE.employer.length, 7);

  for (const role of roles) {
    const steps = TOUR_STEPS_BY_ROLE[role];
    assert.equal(steps[0].kind, 'welcome', `${role} tour should begin with welcome step`);

    for (const step of steps) {
      assert.equal(step.role, role);
      const enCopy = TRANSLATIONS.en.tour.steps[step.id];
      const bmCopy = TRANSLATIONS.bm.tour.steps[step.id];
      assert.ok(enCopy && enCopy.title.trim().length > 0, `Missing EN title for ${step.id}`);
      assert.ok(enCopy && enCopy.body.trim().length > 0, `Missing EN body for ${step.id}`);
      assert.ok(enCopy && enCopy.tip.trim().length > 0, `Missing EN tip for ${step.id}`);
      assert.ok(bmCopy && bmCopy.title.trim().length > 0, `Missing BM title for ${step.id}`);
      assert.ok(bmCopy && bmCopy.body.trim().length > 0, `Missing BM body for ${step.id}`);
      assert.ok(bmCopy && bmCopy.tip.trim().length > 0, `Missing BM tip for ${step.id}`);
    }
  }

  // Verify exact stakeholder-approved welcome messages (updated with FIX-10 inclusive terminology)
  assert.equal(
    TRANSLATIONS.en.tour.steps.grad_welcome.body,
    "Welcome to SaHARA! Let's explore how to build your talent profile and discover career opportunities."
  );
  assert.equal(
    TRANSLATIONS.en.tour.steps.cedec_welcome.body,
    "Welcome to SaHARA! Let's explore how to manage graduate and student talent, industry partners and career referrals."
  );
  assert.equal(
    TRANSLATIONS.en.tour.steps.emp_welcome.body,
    "Welcome to SaHARA! Let's explore how to manage recruitment requirements and review suitable graduate and student referrals."
  );
});

test('Tour preference storage keys sanitize identifiers, never store emails, and isolate accounts, roles, and demo workspaces', () => {
  assert.equal(sanitizeOpaqueStorageId('user@ums.edu.my'), 'anon');
  assert.equal(sanitizeOpaqueStorageId('usr_9a8b7c-01'), 'usr_9a8b7c-01');
  assert.equal(sanitizeOpaqueStorageId(''), 'anon');

  const keyUserA = buildTourStorageKey({
    role: 'graduate',
    isDemo: false,
    userId: 'usr_alpha_1',
  });
  const keyUserB = buildTourStorageKey({
    role: 'graduate',
    isDemo: false,
    userId: 'usr_beta_2',
  });
  const keyRoleAdmin = buildTourStorageKey({
    role: 'cedec_admin',
    isDemo: false,
    userId: 'usr_alpha_1',
  });
  const keyDemoGrad = buildTourStorageKey({
    role: 'graduate',
    isDemo: true,
    userId: 'demo-grad-1',
    demoWorkspaceEpoch: 'dw_test_epoch_1',
  });

  assert.notEqual(keyUserA, keyUserB);
  assert.notEqual(keyUserA, keyRoleAdmin);
  assert.notEqual(keyUserA, keyDemoGrad);
  assert.ok(keyUserA.startsWith(`sahara_tour_v${TOUR_PREFERENCE_VERSION}_user_`));
  assert.ok(keyDemoGrad.startsWith(`sahara_tour_v${TOUR_PREFERENCE_VERSION}_demo_`));
});

test('Persistence tracks completion/skip per account and isolates demo workspaces from real preferences', () => {
  const realStorage = createMockStorage();
  const demoStorage = createMockStorage();

  const ctxRealA = { role: 'graduate' as const, isDemo: false, userId: 'acct_a' };
  const ctxRealB = { role: 'graduate' as const, isDemo: false, userId: 'acct_b' };

  assert.equal(readTourPreference(ctxRealA, realStorage), null);
  writeTourPreference(ctxRealA, 'completed', realStorage);
  assert.equal(readTourPreference(ctxRealA, realStorage)?.status, 'completed');
  // Account B remains unaffected on the same browser
  assert.equal(readTourPreference(ctxRealB, realStorage), null);

  // Demo workspace uses separate session-scoped epoch
  const epoch1 = getOrCreateDemoWorkspaceEpoch(demoStorage);
  const ctxDemo1 = {
    role: 'graduate' as const,
    isDemo: true,
    demoWorkspaceEpoch: epoch1,
  };
  writeTourPreference(ctxDemo1, 'skipped', demoStorage);
  assert.equal(readTourPreference(ctxDemo1, demoStorage)?.status, 'skipped');

  // Rotating/clearing demo workspace creates fresh state without touching realStorage
  const epoch2 = resetDemoWorkspaceEpoch(demoStorage);
  assert.notEqual(epoch1, epoch2);
  const ctxDemo2 = {
    role: 'graduate' as const,
    isDemo: true,
    demoWorkspaceEpoch: epoch2,
  };
  assert.equal(readTourPreference(ctxDemo2, demoStorage), null);
  assert.equal(readTourPreference(ctxRealA, realStorage)?.status, 'completed');

  clearDemoWorkspaceEpoch(demoStorage);
});

test('Blocked browser storage degrades gracefully via in-memory fallback without throwing', () => {
  const blocked = createThrowingStorage();
  const ctx = { role: 'employer' as const, isDemo: false, userId: 'acct_blocked_storage' };
  const written = writeTourPreference(ctx, 'completed', blocked);
  assert.equal(written.status, 'completed');
  const readBack = readTourPreference(ctx, blocked);
  assert.equal(readBack?.status, 'completed');
});

test('shouldAutoStartTour enforces loading, modal, unsaved-form, role-match, and completion guards', () => {
  const base = {
    isPortalView: true,
    isBooting: false,
    isIntroVisible: false,
    isDemoModalOpen: false,
    portalReady: true,
    portalRoleMatchesUser: true,
    hasActiveModal: false,
    hasUnsavedChanges: false,
    preference: null,
  };

  assert.equal(shouldAutoStartTour(base), true);
  assert.equal(shouldAutoStartTour({ ...base, isPortalView: false }), false);
  assert.equal(shouldAutoStartTour({ ...base, isBooting: true }), false);
  assert.equal(shouldAutoStartTour({ ...base, isIntroVisible: true }), false);
  assert.equal(shouldAutoStartTour({ ...base, isDemoModalOpen: true }), false);
  assert.equal(shouldAutoStartTour({ ...base, portalReady: false }), false);
  assert.equal(shouldAutoStartTour({ ...base, portalRoleMatchesUser: false }), false);
  assert.equal(shouldAutoStartTour({ ...base, hasActiveModal: true }), false);
  assert.equal(shouldAutoStartTour({ ...base, hasUnsavedChanges: true }), false);
  assert.equal(
    shouldAutoStartTour({
      ...base,
      preference: {
        version: TOUR_PREFERENCE_VERSION,
        status: 'completed',
        updatedAt: new Date().toISOString(),
      },
    }),
    false
  );
  assert.equal(
    shouldAutoStartTour({
      ...base,
      preference: {
        version: TOUR_PREFERENCE_VERSION,
        status: 'skipped',
        updatedAt: new Date().toISOString(),
      },
    }),
    false
  );
});

test('resolveActiveTourSteps skips unavailable steps and recalculates total count cleanly', () => {
  const full = resolveActiveTourSteps('employer');
  const trimmed = resolveActiveTourSteps('employer', new Set(['emp_company']));
  assert.equal(trimmed.length, full.length - 1);
  assert.ok(!trimmed.some((s) => s.id === 'emp_company'));
});

test('computeTooltipPosition keeps tooltips inside viewport across desktop, tablet, and mobile layouts', () => {
  // Centered when no target (welcome / fallback)
  const centered = computeTooltipPosition({
    targetRect: null,
    tooltipWidth: 420,
    tooltipHeight: 280,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(centered.mode, 'center');

  // Mobile uses bottom-sheet mode
  const mobile = computeTooltipPosition({
    targetRect: { top: 120, left: 16, width: 358, height: 140, right: 374, bottom: 260 },
    tooltipWidth: 358,
    tooltipHeight: 260,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(mobile.mode, 'bottom-sheet');

  // Desktop target near top places tooltip cleanly below within viewport
  const desktopBelow = computeTooltipPosition({
    targetRect: { top: 100, left: 300, width: 800, height: 140, right: 1100, bottom: 240 },
    tooltipWidth: 420,
    tooltipHeight: 280,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(desktopBelow.mode, 'anchored');
  assert.equal(desktopBelow.placement, 'bottom');
  assert.ok(desktopBelow.top! >= 240 && desktopBelow.top! + 280 <= 900);
  assert.ok(desktopBelow.left! >= 16 && desktopBelow.left! + 420 <= 1440 - 16);

  // Desktop target near bottom edge flips cleanly above target
  const desktopAbove = computeTooltipPosition({
    targetRect: { top: 680, left: 300, width: 800, height: 180, right: 1100, bottom: 860 },
    tooltipWidth: 420,
    tooltipHeight: 280,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(desktopAbove.mode, 'anchored');
  assert.equal(desktopAbove.placement, 'top');
  assert.ok(desktopAbove.top! >= 16 && desktopAbove.top! + 280 <= 680);

  // Tablet target near right edge stays clamped inside viewport width
  const tabletEdge = computeTooltipPosition({
    targetRect: { top: 140, left: 600, width: 150, height: 100, right: 750, bottom: 240 },
    tooltipWidth: 400,
    tooltipHeight: 260,
    viewportWidth: 768,
    viewportHeight: 1024,
  });
  assert.equal(tabletEdge.mode, 'anchored');
  assert.ok(tabletEdge.left! >= 16 && tabletEdge.left! + 400 <= 768 - 16);
});
