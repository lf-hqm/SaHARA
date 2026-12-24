/**
 * Pure save-lifecycle reconciliation helpers (UX-5C-003).
 *
 * When a save request resolves after a delay, fields that the user did NOT edit
 * while the save was in flight adopt the authoritative server response, while any
 * field edited by the user after the save began is strictly preserved rather than
 * silently overwritten.
 */

import type {
  ExtendedGraduateProfileFields,
  ProfessionalReferenceEntry,
} from './profileContracts';
import type { GraduateProfile } from './types';

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export const CORE_LEGACY_EDITABLE_KEYS: readonly (keyof GraduateProfile)[] = [
  'full_name',
  'phone',
  'institution',
  'faculty',
  'qualification_level',
  'programme',
  'graduation_year',
  'transcript_status',
  'technical_skills',
  'practical_skills',
  'soft_skills',
  'fyp_title',
  'fyp_summary',
  'fyp_not_applicable',
  'internship_org',
  'internship_role',
  'internship_summary',
  'internship_not_applicable',
  'certifications',
  'employment_status',
  'preferred_field',
  'preferred_location',
  'availability',
  'experience_years',
  'expected_salary_rm',
  'languages',
  'portfolio_url',
  'career_summary',
] as const;

export const EXTENDED_EDITABLE_KEYS: readonly (keyof Required<ExtendedGraduateProfileFields>)[] = [
  'academic_stage',
  'opportunity_preference',
  'expected_graduation_month',
  'cgpa',
  'cgpa_scale',
  'headline',
  'current_location',
  'linkedin_url',
  'github_url',
  'other_links',
  'additional_education',
  'work_experiences',
  'projects',
  'activities_awards',
  'detailed_certifications',
] as const;

export function reconcileCoreDraftAfterSave(params: {
  currentDraft: GraduateProfile;
  currentSalaryInput: string;
  submittedCore: GraduateProfile;
  submittedSalaryInput: string;
  savedFromServer: GraduateProfile;
}): {
  nextDraft: GraduateProfile;
  nextSalaryInput: string;
  preservedNewerEdits: boolean;
} {
  const {
    currentDraft,
    currentSalaryInput,
    submittedCore,
    submittedSalaryInput,
    savedFromServer,
  } = params;

  const nextDraft: GraduateProfile = {
    ...savedFromServer,
  };
  let preservedNewerEdits = false;

  for (const key of CORE_LEGACY_EDITABLE_KEYS) {
    if (key === 'expected_salary_rm') continue;
    if (!stableEqual(currentDraft[key], submittedCore[key])) {
      (nextDraft as unknown as Record<string, unknown>)[key] = currentDraft[key];
      preservedNewerEdits = true;
    }
  }

  let nextSalaryInput =
    savedFromServer.expected_salary_rm !== null && savedFromServer.expected_salary_rm !== undefined
      ? String(savedFromServer.expected_salary_rm)
      : '';

  if (currentSalaryInput !== submittedSalaryInput) {
    nextSalaryInput = currentSalaryInput;
    preservedNewerEdits = true;
  }

  return { nextDraft, nextSalaryInput, preservedNewerEdits };
}

export function reconcileExtendedDraftAfterSave(params: {
  currentDraft: Required<ExtendedGraduateProfileFields>;
  currentCgpaInput: string;
  currentScaleInput: string;
  submittedExt: Required<ExtendedGraduateProfileFields>;
  submittedCgpaInput: string;
  submittedScaleInput: string;
  savedFromServer: Required<ExtendedGraduateProfileFields>;
}): {
  nextDraft: Required<ExtendedGraduateProfileFields>;
  nextCgpaInput: string;
  nextScaleInput: string;
  preservedNewerEdits: boolean;
} {
  const {
    currentDraft,
    currentCgpaInput,
    currentScaleInput,
    submittedExt,
    submittedCgpaInput,
    submittedScaleInput,
    savedFromServer,
  } = params;

  const nextDraft: Required<ExtendedGraduateProfileFields> = {
    ...savedFromServer,
  };
  let preservedNewerEdits = false;

  for (const key of EXTENDED_EDITABLE_KEYS) {
    if (key === 'cgpa' || key === 'cgpa_scale') continue;
    if (!stableEqual(currentDraft[key], submittedExt[key])) {
      (nextDraft as unknown as Record<string, unknown>)[key] = currentDraft[key];
      preservedNewerEdits = true;
    }
  }

  let nextCgpaInput = savedFromServer.cgpa !== null ? String(savedFromServer.cgpa) : '';
  let nextScaleInput =
    savedFromServer.cgpa_scale !== null ? String(savedFromServer.cgpa_scale) : '';

  if (currentCgpaInput !== submittedCgpaInput || currentScaleInput !== submittedScaleInput) {
    nextCgpaInput = currentCgpaInput;
    nextScaleInput = currentScaleInput;
    preservedNewerEdits = true;
  }

  return { nextDraft, nextCgpaInput, nextScaleInput, preservedNewerEdits };
}

export function reconcileReferencesDraftAfterSave(params: {
  currentDraft: ProfessionalReferenceEntry[];
  submittedRefs: ProfessionalReferenceEntry[];
  savedFromServer: ProfessionalReferenceEntry[];
}): {
  nextDraft: ProfessionalReferenceEntry[];
  preservedNewerEdits: boolean;
} {
  const { currentDraft, submittedRefs, savedFromServer } = params;
  if (!stableEqual(currentDraft, submittedRefs)) {
    return {
      nextDraft: currentDraft.map((item) => ({ ...item })),
      preservedNewerEdits: true,
    };
  }
  return {
    nextDraft: savedFromServer.map((item) => ({ ...item })),
    preservedNewerEdits: false,
  };
}

// ============================================================================
// Step 5C.3 Final Safeguard (UX-5C-004):
// Synchronous dirty-state evaluation & explicit Save & Continue navigation gate
// ============================================================================

const STRICT_DRAFT_DECIMAL_RE = /^(?:\d+(?:\.\d+)?|\.\d+)$/;

export function parseOptionalDecimalDraftInput(raw: string): number | null | 'invalid' {
  if (raw === '') return null;
  const trimmed = raw.trim();
  if (trimmed === '') return 'invalid';
  if (!STRICT_DRAFT_DECIMAL_RE.test(trimmed)) return 'invalid';
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : 'invalid';
}

export type PersistenceLayerId = 'core' | 'extended' | 'references';

export interface DirtyLayerSummary {
  coreDirtyKeys: (keyof GraduateProfile)[];
  extDirtyKeys: (keyof Required<ExtendedGraduateProfileFields>)[];
  coreDirty: boolean;
  extDirty: boolean;
  refsDirty: boolean;
  unfinishedEntryOpen: boolean;
  hasUnfinishedStructuredDraft: boolean;
  anyDirty: boolean;
  dirtyLayers: PersistenceLayerId[];
}

export function computeDirtyLayerSummary(params: {
  savedCore: GraduateProfile;
  coreDraft: GraduateProfile;
  salaryInput: string;
  extLoaded: boolean;
  savedExt: Required<ExtendedGraduateProfileFields>;
  extDraft: Required<ExtendedGraduateProfileFields>;
  cgpaInput: string;
  cgpaScaleInput: string;
  savedRefs: ProfessionalReferenceEntry[];
  refsDraft: ProfessionalReferenceEntry[];
  structuredDraftOpen: boolean;
  structuredDraftDirty: boolean;
}): DirtyLayerSummary {
  const {
    savedCore,
    coreDraft,
    salaryInput,
    extLoaded,
    savedExt,
    extDraft,
    cgpaInput,
    cgpaScaleInput,
    savedRefs,
    refsDraft,
    structuredDraftOpen,
    structuredDraftDirty,
  } = params;

  const coreDirtyKeys: (keyof GraduateProfile)[] = [];
  for (const key of CORE_LEGACY_EDITABLE_KEYS) {
    if (key === 'expected_salary_rm') {
      const trimmed = salaryInput.trim();
      const parsed = trimmed === '' ? null : Number(trimmed);
      const savedVal = savedCore.expected_salary_rm ?? null;
      if ((trimmed !== '' && Number.isNaN(parsed)) || parsed !== savedVal) {
        coreDirtyKeys.push(key);
      }
    } else if (!stableEqual(coreDraft[key], savedCore[key])) {
      coreDirtyKeys.push(key);
    }
  }

  const extDirtyKeys: (keyof Required<ExtendedGraduateProfileFields>)[] = [];
  if (extLoaded) {
    for (const key of EXTENDED_EDITABLE_KEYS) {
      if (key === 'cgpa') {
        const parsed = parseOptionalDecimalDraftInput(cgpaInput);
        if (parsed === 'invalid' || parsed !== savedExt.cgpa) {
          extDirtyKeys.push('cgpa');
        }
      } else if (key === 'cgpa_scale') {
        const parsed = parseOptionalDecimalDraftInput(cgpaScaleInput);
        if (parsed === 'invalid' || parsed !== savedExt.cgpa_scale) {
          extDirtyKeys.push('cgpa_scale');
        }
      } else if (!stableEqual(extDraft[key], savedExt[key])) {
        extDirtyKeys.push(key);
      }
    }
  }

  const coreDirty = coreDirtyKeys.length > 0;
  const extDirty = extDirtyKeys.length > 0;
  const refsDirty = !stableEqual(refsDraft, savedRefs);
  const hasUnfinishedStructuredDraft = structuredDraftOpen && structuredDraftDirty;
  const anyDirty = coreDirty || extDirty || refsDirty || hasUnfinishedStructuredDraft;

  const dirtyLayers: PersistenceLayerId[] = [];
  if (coreDirty) dirtyLayers.push('core');
  if (extDirty) dirtyLayers.push('extended');
  if (refsDirty) dirtyLayers.push('references');

  return {
    coreDirtyKeys,
    extDirtyKeys,
    coreDirty,
    extDirty,
    refsDirty,
    unfinishedEntryOpen: structuredDraftOpen,
    hasUnfinishedStructuredDraft,
    anyDirty,
    dirtyLayers,
  };
}

export type SaveAndContinueBlockReason =
  | 'ready'
  | 'busy'
  | 'session_invalidated'
  | 'unfinished_entry'
  | 'request_failed'
  | 'newer_edits_remain'
  | 'dirty_layers_remain';

export interface SaveAndContinueOutcome {
  canNavigate: boolean;
  reason: SaveAndContinueBlockReason;
  preservedNewerEdits: boolean;
  remainingDirtyLayers: Array<PersistenceLayerId | 'employment_status'>;
}

export function evaluateSaveAndContinueOutcome(params: {
  sessionValid: boolean;
  requestsSucceeded: boolean;
  preservedNewerEdits: boolean;
  remainingDirty: Pick<
    DirtyLayerSummary,
    'anyDirty' | 'unfinishedEntryOpen' | 'hasUnfinishedStructuredDraft' | 'dirtyLayers'
  >;
  statusDirtyAfterSave?: boolean;
}): SaveAndContinueOutcome {
  const {
    sessionValid,
    requestsSucceeded,
    preservedNewerEdits,
    remainingDirty,
    statusDirtyAfterSave = false,
  } = params;

  const remainingDirtyLayers: Array<PersistenceLayerId | 'employment_status'> = [
    ...remainingDirty.dirtyLayers,
  ];
  if (statusDirtyAfterSave) {
    remainingDirtyLayers.push('employment_status');
  }

  if (!sessionValid) {
    return {
      canNavigate: false,
      reason: 'session_invalidated',
      preservedNewerEdits,
      remainingDirtyLayers,
    };
  }

  if (!requestsSucceeded) {
    return {
      canNavigate: false,
      reason: 'request_failed',
      preservedNewerEdits,
      remainingDirtyLayers,
    };
  }

  if (remainingDirty.unfinishedEntryOpen || remainingDirty.hasUnfinishedStructuredDraft) {
    return {
      canNavigate: false,
      reason: 'unfinished_entry',
      preservedNewerEdits,
      remainingDirtyLayers,
    };
  }

  if (preservedNewerEdits) {
    return {
      canNavigate: false,
      reason: 'newer_edits_remain',
      preservedNewerEdits: true,
      remainingDirtyLayers,
    };
  }

  if (remainingDirty.anyDirty || statusDirtyAfterSave) {
    return {
      canNavigate: false,
      reason: 'dirty_layers_remain',
      preservedNewerEdits: false,
      remainingDirtyLayers,
    };
  }

  return {
    canNavigate: true,
    reason: 'ready',
    preservedNewerEdits: false,
    remainingDirtyLayers: [],
  };
}

