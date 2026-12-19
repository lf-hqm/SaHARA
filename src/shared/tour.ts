import type { UserRole } from './types';

export const TOUR_PREFERENCE_VERSION = 1;
export const DEMO_WORKSPACE_EPOCH_KEY = 'sahara_demo_workspace_epoch_v1';

export type TourCompletionStatus = 'completed' | 'skipped';

export interface TourPreferenceRecord {
  version: number;
  status: TourCompletionStatus;
  updatedAt: string;
}

export interface TourPersistenceContext {
  role: UserRole;
  isDemo: boolean;
  /** Opaque user identifier (user.id). Never pass email addresses or PII. */
  userId?: string | null;
  /** Session-scoped opaque epoch for isolated demo workspaces (never a secret token). */
  demoWorkspaceEpoch?: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type GraduateTourStepId =
  | 'grad_welcome'
  | 'grad_dashboard'
  | 'grad_personal_academic'
  | 'grad_skills_competency'
  | 'grad_resume'
  | 'grad_referrals'
  | 'grad_employment'
  | 'grad_help';

export type CareerCentreTourStepId =
  | 'cedec_welcome'
  | 'cedec_overview'
  | 'cedec_graduates'
  | 'cedec_search_filter'
  | 'cedec_partners'
  | 'cedec_matching'
  | 'cedec_referrals'
  | 'cedec_employment'
  | 'cedec_help';

export type EmployerTourStepId =
  | 'emp_welcome'
  | 'emp_company'
  | 'emp_requirements'
  | 'emp_referrals'
  | 'emp_candidate_info'
  | 'emp_recruitment_status'
  | 'emp_help';

export type TourStepId = GraduateTourStepId | CareerCentreTourStepId | EmployerTourStepId;

export interface TourStepDefinition {
  id: TourStepId;
  role: UserRole;
  kind: 'welcome' | 'spotlight';
  /** Portal section/tab identifier to activate safely before highlighting */
  tab?: string;
  /** Optional sub-section identifier (e.g. GraduatePortal profileSection) */
  subTab?: string;
  /** Stable primary data-tour attribute value */
  target?: string;
  /** Optional fallback data-tour attribute when primary element is absent (e.g. empty list) */
  fallbackTarget?: string;
  /** Skip step automatically if neither target nor fallbackTarget can be rendered */
  skipIfMissing?: boolean;
}

export const TOUR_STEPS_BY_ROLE: Record<UserRole, readonly TourStepDefinition[]> = {
  graduate: [
    {
      id: 'grad_welcome',
      role: 'graduate',
      kind: 'welcome',
    },
    {
      id: 'grad_dashboard',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'home',
      target: 'grad-dashboard-overview',
    },
    {
      id: 'grad_personal_academic',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'profile',
      subTab: 'education',
      target: 'grad-profile-education',
    },
    {
      id: 'grad_skills_competency',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'profile',
      subTab: 'skills',
      target: 'grad-profile-skills',
    },
    {
      id: 'grad_resume',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'resume',
      target: 'grad-resume-section',
    },
    {
      id: 'grad_referrals',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'referrals',
      target: 'grad-referrals-section',
    },
    {
      id: 'grad_employment',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'status',
      target: 'grad-employment-status',
    },
    {
      id: 'grad_help',
      role: 'graduate',
      kind: 'spotlight',
      tab: 'help',
      target: 'grad-help-replay',
    },
  ],
  cedec_admin: [
    {
      id: 'cedec_welcome',
      role: 'cedec_admin',
      kind: 'welcome',
    },
    {
      id: 'cedec_overview',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'overview',
      target: 'cedec-overview-kpis',
    },
    {
      id: 'cedec_graduates',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'graduates',
      target: 'cedec-graduates-header',
    },
    {
      id: 'cedec_search_filter',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'graduates',
      target: 'cedec-graduates-filters',
    },
    {
      id: 'cedec_partners',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'companies',
      target: 'cedec-companies-section',
    },
    {
      id: 'cedec_matching',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'requests',
      target: 'cedec-requests-section',
    },
    {
      id: 'cedec_referrals',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'referrals',
      target: 'cedec-referrals-workflow',
    },
    {
      id: 'cedec_employment',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'overview',
      target: 'cedec-employment-tracking',
    },
    {
      id: 'cedec_help',
      role: 'cedec_admin',
      kind: 'spotlight',
      tab: 'help',
      target: 'cedec-help-replay',
    },
  ],
  employer: [
    {
      id: 'emp_welcome',
      role: 'employer',
      kind: 'welcome',
    },
    {
      id: 'emp_company',
      role: 'employer',
      kind: 'spotlight',
      tab: 'company',
      target: 'emp-company-profile',
    },
    {
      id: 'emp_requirements',
      role: 'employer',
      kind: 'spotlight',
      tab: 'requests',
      target: 'emp-hiring-requests',
    },
    {
      id: 'emp_referrals',
      role: 'employer',
      kind: 'spotlight',
      tab: 'referrals',
      target: 'emp-referrals-section',
    },
    {
      id: 'emp_candidate_info',
      role: 'employer',
      kind: 'spotlight',
      tab: 'referrals',
      target: 'emp-candidate-info',
      fallbackTarget: 'emp-referrals-section',
    },
    {
      id: 'emp_recruitment_status',
      role: 'employer',
      kind: 'spotlight',
      tab: 'referrals',
      target: 'emp-recruitment-status',
      fallbackTarget: 'emp-referrals-section',
    },
    {
      id: 'emp_help',
      role: 'employer',
      kind: 'spotlight',
      tab: 'help',
      target: 'emp-help-replay',
    },
  ],
};

// In-memory fallback when browser storage is blocked or unavailable
const memoryTourStore = new Map<string, string>();

/**
 * Sanitizes an opaque identifier for safe use in browser storage keys.
 * Rejects email-like values so PII is never persisted in storage keys.
 */
export function sanitizeOpaqueStorageId(rawId: string | null | undefined): string {
  if (!rawId) return 'anon';
  const trimmed = rawId.trim();
  if (!trimmed || trimmed.includes('@')) return 'anon';
  const safe = trimmed.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return safe || 'anon';
}

export function buildTourStorageKey(context: TourPersistenceContext): string {
  if (context.isDemo) {
    const epoch = sanitizeOpaqueStorageId(context.demoWorkspaceEpoch || 'session');
    return `sahara_tour_v${TOUR_PREFERENCE_VERSION}_demo_${epoch}_${context.role}`;
  }
  const userKey = sanitizeOpaqueStorageId(context.userId);
  return `sahara_tour_v${TOUR_PREFERENCE_VERSION}_user_${userKey}_${context.role}`;
}

function getDefaultStorage(isDemo: boolean): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return isDemo ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function readTourPreference(
  context: TourPersistenceContext,
  customStorage?: StorageLike | null
): TourPreferenceRecord | null {
  const key = buildTourStorageKey(context);
  const storage = customStorage !== undefined ? customStorage : getDefaultStorage(context.isDemo);

  let raw: string | null = null;
  if (storage) {
    try {
      raw = storage.getItem(key);
    } catch {
      raw = memoryTourStore.get(key) ?? null;
    }
  } else {
    raw = memoryTourStore.get(key) ?? null;
  }

  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TourPreferenceRecord>;
    if (
      parsed &&
      parsed.version === TOUR_PREFERENCE_VERSION &&
      (parsed.status === 'completed' || parsed.status === 'skipped') &&
      typeof parsed.updatedAt === 'string'
    ) {
      return {
        version: parsed.version,
        status: parsed.status,
        updatedAt: parsed.updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeTourPreference(
  context: TourPersistenceContext,
  status: TourCompletionStatus,
  customStorage?: StorageLike | null
): TourPreferenceRecord {
  const key = buildTourStorageKey(context);
  const record: TourPreferenceRecord = {
    version: TOUR_PREFERENCE_VERSION,
    status,
    updatedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(record);
  memoryTourStore.set(key, serialized);

  const storage = customStorage !== undefined ? customStorage : getDefaultStorage(context.isDemo);
  if (storage) {
    try {
      storage.setItem(key, serialized);
    } catch {
      // Storage blocked or quota exceeded — in-memory fallback already updated
    }
  }
  return record;
}

export function getOrCreateDemoWorkspaceEpoch(customStorage?: StorageLike | null): string {
  const storage = customStorage !== undefined ? customStorage : getDefaultStorage(true);
  if (storage) {
    try {
      const existing = storage.getItem(DEMO_WORKSPACE_EPOCH_KEY);
      if (existing) return sanitizeOpaqueStorageId(existing);
    } catch {
      // Fall through to generate
    }
  }
  const existingMem = memoryTourStore.get(DEMO_WORKSPACE_EPOCH_KEY);
  if (existingMem) return existingMem;

  const fresh = `dw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  memoryTourStore.set(DEMO_WORKSPACE_EPOCH_KEY, fresh);
  if (storage) {
    try {
      storage.setItem(DEMO_WORKSPACE_EPOCH_KEY, fresh);
    } catch {
      // Ignore storage failures
    }
  }
  return fresh;
}

export function resetDemoWorkspaceEpoch(customStorage?: StorageLike | null): string {
  const storage = customStorage !== undefined ? customStorage : getDefaultStorage(true);
  const prevEpoch = memoryTourStore.get(DEMO_WORKSPACE_EPOCH_KEY);
  memoryTourStore.delete(DEMO_WORKSPACE_EPOCH_KEY);

  // Clean up previous demo tour keys in memory
  if (prevEpoch) {
    const prefix = `sahara_tour_v${TOUR_PREFERENCE_VERSION}_demo_${prevEpoch}_`;
    for (const k of Array.from(memoryTourStore.keys())) {
      if (k.startsWith(prefix)) memoryTourStore.delete(k);
    }
  }

  if (storage) {
    try {
      const storedPrev = storage.getItem(DEMO_WORKSPACE_EPOCH_KEY);
      storage.removeItem(DEMO_WORKSPACE_EPOCH_KEY);
      if (storedPrev) {
        const roles: UserRole[] = ['graduate', 'cedec_admin', 'employer'];
        for (const r of roles) {
          storage.removeItem(
            buildTourStorageKey({
              role: r,
              isDemo: true,
              demoWorkspaceEpoch: storedPrev,
            })
          );
        }
      }
    } catch {
      // Ignore storage failures
    }
  }

  return getOrCreateDemoWorkspaceEpoch(customStorage);
}

export function clearDemoWorkspaceEpoch(customStorage?: StorageLike | null): void {
  const storage = customStorage !== undefined ? customStorage : getDefaultStorage(true);
  const prevEpoch = memoryTourStore.get(DEMO_WORKSPACE_EPOCH_KEY);
  memoryTourStore.delete(DEMO_WORKSPACE_EPOCH_KEY);
  if (prevEpoch) {
    const prefix = `sahara_tour_v${TOUR_PREFERENCE_VERSION}_demo_${prevEpoch}_`;
    for (const k of Array.from(memoryTourStore.keys())) {
      if (k.startsWith(prefix)) memoryTourStore.delete(k);
    }
  }
  if (storage) {
    try {
      const storedPrev = storage.getItem(DEMO_WORKSPACE_EPOCH_KEY);
      storage.removeItem(DEMO_WORKSPACE_EPOCH_KEY);
      if (storedPrev) {
        const roles: UserRole[] = ['graduate', 'cedec_admin', 'employer'];
        for (const r of roles) {
          storage.removeItem(
            buildTourStorageKey({
              role: r,
              isDemo: true,
              demoWorkspaceEpoch: storedPrev,
            })
          );
        }
      }
    } catch {
      // Ignore storage failures
    }
  }
}

export function shouldAutoStartTour(params: {
  isPortalView: boolean;
  isBooting: boolean;
  isIntroVisible: boolean;
  isDemoModalOpen: boolean;
  portalReady: boolean;
  portalRoleMatchesUser: boolean;
  hasActiveModal: boolean;
  hasUnsavedChanges: boolean;
  preference: TourPreferenceRecord | null;
}): boolean {
  if (!params.isPortalView) return false;
  if (params.isBooting || params.isIntroVisible || params.isDemoModalOpen) return false;
  if (!params.portalReady || !params.portalRoleMatchesUser) return false;
  if (params.hasActiveModal || params.hasUnsavedChanges) return false;
  if (params.preference !== null) return false;
  return true;
}

export function resolveActiveTourSteps(
  role: UserRole,
  excludedStepIds: ReadonlySet<string> = new Set()
): TourStepDefinition[] {
  return TOUR_STEPS_BY_ROLE[role].filter((step) => !excludedStepIds.has(step.id));
}

export interface ViewportRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export type TooltipPlacementMode = 'center' | 'bottom-sheet' | 'anchored';

export interface TooltipLayout {
  mode: TooltipPlacementMode;
  top?: number;
  left?: number;
  placement?: 'bottom' | 'top' | 'right' | 'left' | 'center';
}

export function computeTooltipPosition(params: {
  targetRect: ViewportRect | null;
  tooltipWidth: number;
  tooltipHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  stickyTopOffset?: number;
  mobileBottomOffset?: number;
  margin?: number;
  gap?: number;
}): TooltipLayout {
  const {
    targetRect,
    tooltipWidth,
    tooltipHeight,
    viewportWidth,
    viewportHeight,
    stickyTopOffset = 16,
    mobileBottomOffset = 16,
    margin = 16,
    gap = 14,
  } = params;

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return { mode: 'center', placement: 'center' };
  }

  // On small screens, use a compact bottom-sheet layout so tooltips never clip or overflow horizontally
  if (viewportWidth < 640) {
    return { mode: 'bottom-sheet', placement: 'bottom' };
  }

  const maxLeft = Math.max(margin, viewportWidth - tooltipWidth - margin);
  const clampLeft = (x: number) => Math.min(Math.max(x, margin), maxLeft);
  const minTop = Math.max(margin, stickyTopOffset);
  const maxTop = Math.max(minTop, viewportHeight - tooltipHeight - mobileBottomOffset);
  const clampTop = (y: number) => Math.min(Math.max(y, minTop), maxTop);

  const centeredLeft = clampLeft(targetRect.left + targetRect.width / 2 - tooltipWidth / 2);

  // 1. Prefer below target
  const belowTop = targetRect.bottom + gap;
  if (belowTop + tooltipHeight <= viewportHeight - mobileBottomOffset) {
    return {
      mode: 'anchored',
      top: Math.round(belowTop),
      left: Math.round(centeredLeft),
      placement: 'bottom',
    };
  }

  // 2. Try above target
  const aboveTop = targetRect.top - gap - tooltipHeight;
  if (aboveTop >= minTop) {
    return {
      mode: 'anchored',
      top: Math.round(aboveTop),
      left: Math.round(centeredLeft),
      placement: 'top',
    };
  }

  // 3. Try right of target
  const rightLeft = targetRect.right + gap;
  if (rightLeft + tooltipWidth <= viewportWidth - margin) {
    return {
      mode: 'anchored',
      top: Math.round(clampTop(targetRect.top + targetRect.height / 2 - tooltipHeight / 2)),
      left: Math.round(rightLeft),
      placement: 'right',
    };
  }

  // 4. Try left of target
  const leftX = targetRect.left - gap - tooltipWidth;
  if (leftX >= margin) {
    return {
      mode: 'anchored',
      top: Math.round(clampTop(targetRect.top + targetRect.height / 2 - tooltipHeight / 2)),
      left: Math.round(leftX),
      placement: 'left',
    };
  }

  // 5. Fallback: clamp cleanly inside viewport (bottom-right or centered) without overlapping edges
  return {
    mode: 'anchored',
    top: Math.round(maxTop),
    left: Math.round(centeredLeft),
    placement: 'bottom',
  };
}
