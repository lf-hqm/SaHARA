import type { ReferralStatus, UserRole } from './types.ts';
import type { SafeResumeDocumentData } from './resumeBuilder.ts';
import type { AcademicStage, OpportunityPreference } from './profileContracts.ts';

export const opportunities = [
  'Internship',
  'Industrial training',
  'Entry-level job',
  'Diploma / TVET job',
] as const;
export const categories = ['STEM', 'TVET', 'STEM & TVET'] as const;
export const arrangements = ['On-site', 'Hybrid', 'Remote'] as const;
export const contracts = ['Full-time', 'Part-time', 'Contract', 'Trainee'] as const;
export const questionTypes = ['Yes / No', 'Single choice', 'Multiple choice', 'Short answer'] as const;
export type Question = {
  id: string;
  prompt: string;
  type: (typeof questionTypes)[number];
  options: string[];
  required: boolean;
};
export type Answers = Record<string, string[]>;
export const maxQuestions = 10;
export const jobLimits = {
  title: 120,
  department: 100,
  location: 140,
  salary: 90,
  duration: 60,
  description: 4000,
  responsibilities: 3000,
  requirements: 3000,
  qualification: 160,
  skills: 500,
};
export type JobInput = Record<keyof typeof jobLimits, string> & {
  opportunity: (typeof opportunities)[number];
  category: (typeof categories)[number];
  arrangement: (typeof arrangements)[number];
  contract: (typeof contracts)[number];
  headcount: number;
  deadline: string;
  start: string;
  questions: Question[];
};
export type JobState = 'Draft' | 'Published' | 'Closed' | 'Archived';
export interface Job {
  id: string;
  company_id: string;
  version: number;
  state: JobState;
  data: JobInput;
  updated_at: string;
}
export type Listing = Job & { company: string; active: boolean };
export const nextJobStates: Record<JobState, JobState[]> = {
  Draft: ['Draft', 'Published', 'Archived'],
  Published: ['Published', 'Closed'],
  Closed: ['Closed', 'Published', 'Archived'],
  Archived: [],
};
export type Progress =
  | 'Submitted'
  | 'Under review'
  | 'Shortlisted'
  | 'Interview scheduled'
  | 'Offered'
  | 'Placed'
  | 'Unsuccessful'
  | 'Withdrawn';
export const transitions: Record<Progress, Progress[]> = {
  Submitted: ['Under review', 'Shortlisted', 'Interview scheduled', 'Unsuccessful'],
  'Under review': ['Shortlisted', 'Interview scheduled', 'Unsuccessful'],
  Shortlisted: ['Interview scheduled', 'Offered', 'Unsuccessful'],
  'Interview scheduled': ['Offered', 'Unsuccessful'],
  Offered: ['Placed', 'Unsuccessful'],
  Placed: [],
  Unsuccessful: [],
  Withdrawn: [],
};
export const referralProgress: Record<ReferralStatus, Progress> = {
  Referred: 'Submitted',
  Shortlisted: 'Shortlisted',
  'Interview Scheduled': 'Interview scheduled',
  'Offer Extended': 'Offered',
  Placed: 'Placed',
  Declined: 'Unsuccessful',
};
export interface Interview {
  at: string;
  mode: 'Online' | 'In person';
  place: string;
  instructions: string;
}
export interface SharedCV {
  data: SafeResumeDocumentData;
  language: 'en' | 'bm';
  fingerprint: string;
}
export type Event = { status: Progress; at: string };
export interface ApplicationData {
  opportunity?: JobInput['opportunity'];
  title: string;
  name: string;
  questions: Question[];
  answers: Answers;
  jobVersion: number;
  notes: string;
  interview: Interview | null;
  cv: SharedCV | null;
  history: Event[];
  readAt: string | null;
}
export interface Application {
  id: string;
  job_id: string;
  company_id: string;
  graduate_id: string;
  state: Progress;
  version: number;
  data: ApplicationData;
  created_at: string;
  updated_at: string;
}
export interface ReferralExtra {
  id: string;
  version: number;
  data: { cv: SharedCV | null; interview: Interview | null; notes: string };
}
export type Review = Omit<Application, 'graduate_id' | 'data' | 'company_id'> & {
  company: string;
  data: Omit<ApplicationData, 'cv'>;
  shared: boolean;
};
export type ReferralReview = {
  id: string;
  version: number;
  shared: boolean;
  interview: Interview | null;
  notes: string;
};
export type Stage = {
  id: string;
  academic_stage: AcademicStage | null;
  opportunity_preference: OpportunityPreference | null;
};
export type Relationship = 'Initial enquiry' | 'Informal relationship' | 'Documentation pending';
export interface Metrics {
  vacancies: number;
  applications: number;
  referrals: number;
  shortlisted: number;
  interviews: number;
  offers: number;
  placed: number;
  trainingPlacements: number;
  awaitingReview: number;
  reviewing: number;
  unsuccessful: number;
  withdrawn: number;
}
export interface Workspace {
  enabled: boolean;
  isolatedDemo: boolean;
  role: UserRole;
  eligible: boolean;
  jobs: Listing[];
  applications: Review[];
  extras: ReferralReview[];
  stages: Stage[];
  saved: string[];
  relationships: Record<string, Relationship>;
  metrics: Metrics;
}
export function malaysiaDate(now = Date.now()) {
  return new Date(now + 28800000).toISOString().slice(0, 10);
}
export function isActive(job: Job) {
  return job.state === 'Published' && job.data.deadline >= malaysiaDate();
}
export function isOpen(status: Progress) {
  return transitions[status].length > 0;
}
export function choices(q: Question) {
  return q.type === 'Yes / No' ? ['Yes', 'No'] : q.options;
}
export function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function validQuestion(q: Question) {
  const selectable = q.type === 'Single choice' || q.type === 'Multiple choice';
  return (
    typeof q.id === 'string' &&
    /^q-[\w-]{1,60}$/.test(q.id) &&
    questionTypes.includes(q.type) &&
    typeof q.required === 'boolean' &&
    typeof q.prompt === 'string' &&
    q.prompt.trim().length >= 2 &&
    q.prompt.length <= 200 &&
    Array.isArray(q.options) &&
    (selectable ? q.options.length >= 2 && q.options.length <= 12 : !q.options.length) &&
    q.options.every(
      (o) => typeof o === 'string' && o.trim().length > 0 && o.length <= 100 && o === o.trim(),
    ) &&
    new Set(q.options.map((x) => x.toLowerCase())).size === q.options.length
  );
}
export function validAnswers(questions: Question[], answers: Answers) {
  if (
    !answers ||
    typeof answers !== 'object' ||
    Array.isArray(answers) ||
    Object.keys(answers).some((key) => !questions.some((q) => q.id === key))
  )
    return false;
  return questions.every((q) => {
    const values = Object.hasOwn(answers, q.id) ? answers[q.id] : [];
    return (
      Array.isArray(values) &&
      (!q.required || values.length > 0) &&
      values.length <= (q.type === 'Multiple choice' ? q.options.length : 1) &&
      new Set(values).size === values.length &&
      values.every(
        (a) =>
          typeof a === 'string' &&
          !!a.trim() &&
          (q.type === 'Short answer' ? a.length <= 500 : choices(q).includes(a)),
      )
    );
  });
}
export function jobError(d: JobInput, publish: boolean) {
  if (
    !d ||
    typeof d !== 'object' ||
    Object.entries(jobLimits).some(([k, max]) => {
      const v = d[k as keyof typeof jobLimits];
      return typeof v !== 'string' || v.length > max;
    }) ||
    d.title.trim().length < 2 ||
    !Number.isInteger(d.headcount) ||
    d.headcount < 1 ||
    d.headcount > 500 ||
    !opportunities.includes(d.opportunity) ||
    !categories.includes(d.category) ||
    !arrangements.includes(d.arrangement) ||
    !contracts.includes(d.contract)
  )
    return 'fields';
  if (
    typeof d.deadline !== 'string' ||
    typeof d.start !== 'string' ||
    (d.deadline && !validDate(d.deadline)) ||
    (d.start && !validDate(d.start)) ||
    (publish && (!d.deadline || d.deadline < malaysiaDate())) ||
    (d.start && d.deadline && d.start < d.deadline)
  )
    return 'dates';
  if (
    publish &&
    (!d.description.trim() ||
      !d.responsibilities.trim() ||
      !d.requirements.trim() ||
      !d.location.trim() ||
      !d.skills.trim() ||
      !d.qualification.trim())
  )
    return 'incomplete';
  if (
    !Array.isArray(d.questions) ||
    d.questions.length > maxQuestions ||
    d.questions.some((q) => !q || !validQuestion(q)) ||
    new Set(d.questions.map((q) => q.id)).size !== d.questions.length
  )
    return 'questions';
  return '';
}
