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
