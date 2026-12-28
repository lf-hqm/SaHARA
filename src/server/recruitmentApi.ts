import crypto from 'node:crypto';
import type { Request } from 'express';
import { db, getActiveDemoWorkspaceId } from './db.ts';
import {
  verifyRecruitmentSchema,
  directoryStages,
  recruitmentEnabled,
  rows,
  save,
} from './recruitmentStore.ts';
import type { StoredUser } from './seedData.ts';
import type { GraduateProfile } from '../shared/types.ts';
import { canReceiveReferral, containsSensitiveIdData } from '../shared/logic.ts';
import { buildSafeResumeDocumentData } from '../shared/resumeBuilder.ts';
import {
  isActive,
  isOpen,
  jobError,
  jobLimits,
  nextJobStates,
  referralProgress,
  transitions,
  validAnswers,
  validDate,
} from '../shared/recruitment.ts';
import type {
  Application,
  Interview,
  Job,
  JobInput,
  JobState,
  Progress,
  ReferralExtra,
  SharedCV,
  Workspace,
} from '../shared/recruitment.ts';

type Actor = Omit<StoredUser, 'password_hash'>;
export class RecruitmentError extends Error {
  status: number;
  constructor(code: string, status = 400) {
    super(code);
    this.status = status;
  }
}
function check(value: unknown, code = 'fields', status = 400): asserts value {
  if (!value) throw new RecruitmentError(code, status);
}
function exact(body: unknown, keys: string[]): asserts body is Record<string, unknown> {
  check(
    body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Object.keys(body).every((k) => keys.includes(k)),
  );
}
function id(value: unknown): string {
  check(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,150}$/.test(value));
  return value;
}
function role(user: Actor, required: Actor['role']) {
  check(user.role === required, 'denied', 403);
}
async function own(user: Actor, requireConsent = true) {
  role(user, 'graduate');
  const profile = await db.findGraduateByUserId(user.id);
  check(profile && (!requireConsent || profile.account_consent), 'consent', 403);
  return profile;
}
async function eligible(companyId: string | null) {
  const company = companyId && (await db.findCompanyById(companyId));
  check(company && canReceiveReferral(company), 'eligibility', 403);
  return company;
}
async function snapshot(profile: GraduateProfile, language: unknown): Promise<SharedCV> {
  check(language === 'en' || language === 'bm');
  const ext = await db.findGraduateExtendedByOwner(profile.id, profile.user_id);
  check(ext, 'changed', 409);
  // Both review and submission use the same allowlisted projection. Never load private rows.
  const data = buildSafeResumeDocumentData(profile, ext, language);
  check(data.full_name && data.email, 'profile');
  const fingerprint = crypto
    .createHash('sha256')
    .update(JSON.stringify([data, language]))
    .digest('hex');
  return { data, language, fingerprint };
}
function interview(raw: unknown): Interview {
  exact(raw, ['at', 'mode', 'place', 'instructions']);
  const { at, mode, place, instructions } = raw;
  check(
    typeof at === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d\d:\d\d$/.test(at) &&
      validDate(at.slice(0, 10)) &&
      Number.isFinite(Date.parse(at + '+08:00')) &&
      (mode === 'Online' || mode === 'In person') &&
      typeof place === 'string' &&
      place.trim().length >= 2 &&
      place.length <= 400 &&
      typeof instructions === 'string' &&
      instructions.length <= 1000,
    'interview',
  );
  if (mode === 'Online') {
    let url: URL | undefined;
    try {
      url = new URL(place);
    } catch {
      throw new RecruitmentError('interview');
    }
    check(url.protocol === 'https:' && !url.username && !url.password && !!url.hostname, 'interview');
  }
  return { at, mode, place: place.trim(), instructions };
}
async function workspace(user: Actor): Promise<Workspace | { enabled: false }> {
  if (!recruitmentEnabled()) return { enabled: false };
  const employer = user.role === 'employer',
    admin = user.role === 'cedec_admin';
  const profile = user.role === 'graduate' ? await own(user, false) : null;
  const companies = await db.listCompanies();
  const allowed = new Map(companies.filter(canReceiveReferral).map((c) => [c.id, c.name]));
  const verified = allowed.has(user.company_id || '');
  const filter = employer ? { company_id: user.company_id || '-' } : {};
  const [jobs, applications, referrals, grads, extras, stages, contacts, saved] = await Promise.all([
    rows('recruitment_jobs', filter),
    rows('recruitment_applications', profile ? { graduate_id: profile.id } : filter),
    db.listReferrals(),
    employer ? db.listGraduates() : [],
    admin ? [] : rows('recruitment_referrals'),
    admin ? directoryStages() : [],
    admin ? rows('recruitment_contacts') : [],
    profile ? rows('recruitment_saved', { graduate_id: profile.id }) : [],
  ]);
  const consenting = new Set(grads.filter((g) => g.account_consent).map((g) => g.id));
  const mine = referrals.filter(
    (r) => admin || (profile ? r.graduate_id === profile.id : r.company_id === user.company_id),
  );
  const visibleRefs = new Map(
    mine.filter((r) => profile || (verified && consenting.has(r.graduate_id))).map((r) => [r.id, r]),
  );
  const listings = jobs.map((j) => ({
    ...j,
    company: companies.find((c) => c.id === j.company_id)?.name || '',
    active: isActive(j) && allowed.has(j.company_id),
  }));
  const count = (state: Progress) =>
    applications.filter((a) => a.state === state).length +
    mine.filter((r) => referralProgress[r.status] === state).length;
  // Preserve the category at submission even when the employer later edits the listing.
  const isTraining = (type?: string) => type === 'Internship' || type === 'Industrial training';
  const categories = new Map(jobs.map((job) => [job.id, job.data.opportunity]));
  const linked = mine.filter((r) => r.status === 'Placed' && r.demand_id);
  const requests = linked.length ? await db.listDemands() : [];
  const requestTypes = new Map(requests.map((d) => [d.id, d.opportunity_type]));
  const metrics = {
    trainingPlacements:
      applications.filter(
        (a) => a.state === 'Placed' && isTraining(a.data.opportunity ?? categories.get(a.job_id)),
      ).length + linked.filter((r) => isTraining(requestTypes.get(r.demand_id!))).length,
    awaitingReview: count('Submitted'),
    reviewing: count('Under review'),
    unsuccessful: count('Unsuccessful'),
    withdrawn: count('Withdrawn'),
    vacancies: listings.filter((j) => j.active).reduce((sum, j) => sum + j.data.headcount, 0),
    applications: applications.length,
    referrals: mine.length,
    shortlisted: count('Shortlisted'),
    interviews: count('Interview scheduled'),
    offers: count('Offered'),
    placed: count('Placed'),
  };
  return {
    enabled: true,
    isolatedDemo: !!getActiveDemoWorkspaceId(),
    role: user.role,
    eligible: profile ? profile.account_consent : admin || verified,
    metrics,
    stages,
    relationships: Object.fromEntries(contacts.map((c) => [c.id, c.stage])),
    saved: saved.filter((s) => s.saved).map((s) => s.job_id),
    jobs: admin
      ? listings.filter((j) => j.active)
      : listings
          .filter((j) => !profile || j.active)
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    applications: admin
      ? []
      : applications
          .filter((a) => profile || (verified && consenting.has(a.graduate_id)))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          .map((a) => {
            const d = a.data;
            return {
              id: a.id,
              job_id: a.job_id,
              version: a.version,
              created_at: a.created_at,
              updated_at: a.updated_at,
              state: a.state,
              company: companies.find((c) => c.id === a.company_id)?.name || '',
              shared: !!d.cv && isOpen(a.state) && (profile !== null || allowed.has(a.company_id)),
              data: {
                title: d.title,
                name: d.name,
                jobVersion: d.jobVersion,
                questions: d.questions,
                answers: d.answers,
                history: d.history,
                interview: d.interview,
                notes: employer ? d.notes : '',
                readAt: profile ? d.readAt : null,
              },
            };
          }),
    extras: extras
      .filter((x) => visibleRefs.has(x.id))
      .map((x) => {
        const ref = visibleRefs.get(x.id)!;
        return {
          id: x.id,
          version: x.version,
          shared:
            !!x.data.cv &&
            (profile !== null || (isOpen(referralProgress[ref.status]) && allowed.has(ref.company_id))),
          interview: x.data.interview,
          notes: employer ? x.data.notes : '',
        };
      }),
  };
}
async function jobWrite(user: Actor, body: Record<string, unknown>) {
  role(user, 'employer');
  const company = await eligible(user.company_id);
  exact(body, ['id', 'version', 'state', 'data']);
  const previous = body.id
    ? (await rows('recruitment_jobs', { id: id(body.id), company_id: company.id }))[0]
    : null;
  check(!body.id || previous, 'missing', 404);
  check(body.version === (previous?.version ?? 0), 'changed', 409);
  const state = body.state as JobState;
  check(
    (previous ? nextJobStates[previous.state] : ['Draft', 'Published']).includes(state),
    'transition',
    409,
  );
  const data = body.data as JobInput;
  exact(data, [
    ...Object.keys(jobLimits),
    'opportunity',
    'category',
    'contract',
    'arrangement',
    'headcount',
    'deadline',
    'start',
    'questions',
  ]);
  const error = jobError(data, state === 'Published');
  check(!error, error);
  for (const q of data.questions) {
    exact(q, ['id', 'prompt', 'type', 'options', 'required']);
    check(
      !/\b(my\s*kad|identity card|passport number|religion|ethnicity|nombor kad pengenalan|agama|kaum|bank account|medical history)\b/i.test(
        [q.prompt, ...q.options].join(' '),
      ),
      'privacy',
    );
  }
  const job: Job = {
    id: previous?.id ?? crypto.randomUUID(),
    version: (previous?.version ?? 0) + 1,
    company_id: company.id,
    state,
    data,
    updated_at: new Date().toISOString(),
  };
  await save('recruitment_jobs', job);
  return { id: job.id };
}
async function apply(user: Actor, b: Record<string, unknown>) {
  const profile = await own(user);
  exact(b, ['job', 'version', 'consent', 'answers', 'language', 'fingerprint']);
  check(b.consent === true, 'consent');
  const [job] = await rows('recruitment_jobs', { id: id(b.job) });
  check(job && isActive(job), 'closed', 409);
  check(job.version === b.version, 'changed', 409);
  await eligible(job.company_id);
  const answers = b.answers as Application['data']['answers'];
  check(validAnswers(job.data.questions, answers), 'answers');
  const cv = await snapshot(profile, b.language);
  check(cv.fingerprint === b.fingerprint, 'changed', 409);
  const now = new Date().toISOString();
  const app: Application = {
    id: crypto.randomUUID(),
    company_id: job.company_id,
    graduate_id: profile.id,
    job_id: job.id,
    version: 1,
    state: 'Submitted',
    created_at: now,
    updated_at: now,
    data: {
      name: cv.data.full_name,
      title: job.data.title,
      opportunity: job.data.opportunity,
      jobVersion: job.version,
      questions: job.data.questions,
      answers,
      cv,
      notes: '',
      interview: null,
      history: [{ status: 'Submitted', at: now }],
      readAt: now,
    },
  };
  await save('recruitment_applications', app);
  return { id: app.id };
}

async function updateApplication(user: Actor, b: Record<string, unknown>) {
  const candidate = user.role === 'graduate';
  const actor = candidate ? await own(user, false) : await eligible(user.company_id);
  if (!candidate) role(user, 'employer');
  const [app] = await rows('recruitment_applications', {
    id: id(b.id),
    ...(candidate ? { graduate_id: actor.id } : { company_id: actor.id }),
  });
  check(app, 'missing', 404);
  check(app.version === b.version, 'changed', 409);
  const now = new Date().toISOString();
  if (candidate) {
    exact(b, ['id', 'version', 'action']);
    if (b.action === 'read') app.data.readAt = now;
    else if (b.action === 'revoke') app.data.cv = null;
    else {
      check(b.action === 'withdraw' && isOpen(app.state), 'transition', 409);
      app.state = 'Withdrawn';
      app.data.cv = null;
      app.updated_at = now;
      app.data.history.push({ status: app.state, at: now });
    }
  } else {
    exact(b, ['id', 'version', 'state', 'notes', 'interview']);
    check((await db.findGraduateById(app.graduate_id))?.account_consent, 'consent', 403);
    const next = b.state as Progress;
    check(next === app.state || transitions[app.state].includes(next), 'transition', 409);
    check(typeof b.notes === 'string' && b.notes.length <= 2000);
    app.data.notes = b.notes;
    if (next === 'Interview scheduled') app.data.interview = interview(b.interview);
    if (next !== app.state || next === 'Interview scheduled') {
      app.updated_at = now;
      app.data.readAt = null;
      if (next !== app.state) app.data.history.push({ status: next, at: now });
    }
    app.state = next;
    if (!isOpen(next)) app.data.cv = null;
  }
  app.version++;
  await save('recruitment_applications', app);
}
async function referralWrite(user: Actor, b: Record<string, unknown>) {
  const referral = await db.findReferralById(id(b.id));
  check(referral, 'missing', 404);
  const candidate = user.role === 'graduate',
    revoke = candidate && b.action === 'revoke';
  const grad = candidate ? await own(user, !revoke) : await db.findGraduateById(referral.graduate_id);
  check(grad && grad.id === referral.graduate_id, 'denied', 403);
  if (!revoke) {
    await eligible(referral.company_id);
    check(grad.account_consent && isOpen(referralProgress[referral.status]), 'denied', 403);
  }
  const [current] = await rows('recruitment_referrals', { id: referral.id });
  check(b.version === (current?.version ?? 0), 'changed', 409);
  const row: ReferralExtra = {
    id: referral.id,
    version: (current?.version ?? 0) + 1,
    data: current?.data ?? { cv: null, interview: null, notes: '' },
  };
  if (candidate) {
    exact(b, ['id', 'version', 'action', 'language', 'consent', 'fingerprint']);
    if (revoke) row.data.cv = null;
    else {
      check(b.action === 'share' && b.consent === true, 'consent');
      const cv = await snapshot(grad, b.language);
      check(cv.fingerprint === b.fingerprint, 'changed', 409);
      row.data.cv = cv;
    }
  } else {
    role(user, 'employer');
    check(referral.company_id === user.company_id, 'denied', 403);
    exact(b, ['id', 'version', 'notes', 'interview']);
    check(typeof b.notes === 'string' && b.notes.length <= 2000);
    row.data.notes = b.notes;
    if (b.interview) {
      check(referral.status === 'Interview Scheduled', 'transition', 409);
      row.data.interview = interview(b.interview);
    }
  }
  await save('recruitment_referrals', row);
}
async function accessCV(user: Actor, kind: string, record: string) {
  role(user, 'employer');
  const employer = await eligible(user.company_id);
  let cv: SharedCV | null = null;
  if (kind === 'application') {
    const [app] = await rows('recruitment_applications', { id: record, company_id: employer.id });
    check(
      app && isOpen(app.state) && (await db.findGraduateById(app.graduate_id))?.account_consent,
      'denied',
      403,
    );
    cv = app.data.cv;
  } else {
    const ref = await db.findReferralById(record);
    check(
      ref &&
        ref.company_id === employer.id &&
        isOpen(referralProgress[ref.status]) &&
        (await db.findGraduateById(ref.graduate_id))?.account_consent,
      'denied',
      403,
    );
    cv = (await rows('recruitment_referrals', { id: record }))[0]?.data.cv;
  }
  check(cv, 'denied', 403);
  return cv;
}
export async function recruitmentRequest(req: Request, user: Actor) {
  await verifyRecruitmentSchema();
  if (req.method === 'GET' && req.path === '/') return workspace(user);
  check(recruitmentEnabled(), 'disabled', 403);
  if (req.method === 'GET') {
    if (req.path === '/preview') return snapshot(await own(user), req.query.language);
    const match = req.path.match(/^\/cv\/(application|referral)\/([\w-]+)$/);
    check(match, 'missing', 404);
    return accessCV(user, match[1], id(match[2]));
  }
  check(req.method === 'POST', 'missing', 405);
  const b: Record<string, unknown> = req.body;
  check(b && typeof b === 'object' && !Array.isArray(b));
  // A generated UUID can end in twelve decimal digits. Only skip structural UUIDs,
  // never user-entered questions, choices, answers, notes or other free text.
  const generatedId =
    /^(?:[a-z]+-)?[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const scan = (key: string, value: unknown) =>
    ['id', 'job', 'company'].includes(key) && typeof value === 'string' && generatedId.test(value)
      ? undefined
      : value;
  check(!containsSensitiveIdData(JSON.parse(JSON.stringify(b, scan))).blocked, 'privacy');
  switch (req.path) {
    case '/jobs':
      return jobWrite(user, b);
    case '/apply':
      return apply(user, b);
    case '/application':
      await updateApplication(user, b);
      break;
    case '/referral':
      await referralWrite(user, b);
      break;
    case '/relationship': {
      role(user, 'cedec_admin');
      exact(b, ['company', 'stage']);
      const company = await db.findCompanyById(id(b.company));
      const stage = b.stage;
      check(
        company?.verification_status === 'pending' &&
          (stage === 'Initial enquiry' ||
            stage === 'Informal relationship' ||
            stage === 'Documentation pending'),
      );
      const [before] = await rows('recruitment_contacts', { id: company.id });
      await save('recruitment_contacts', { id: company.id, version: (before?.version ?? 0) + 1, stage });
      break;
    }
    case '/saved': {
      const profile = await own(user);
      exact(b, ['job', 'saved']);
      const [job] = await rows('recruitment_jobs', { id: id(b.job) });
      check(job && isActive(job) && typeof b.saved === 'boolean', 'closed', 409);
      await eligible(job.company_id);
      const [old] = await rows('recruitment_saved', { job_id: job.id, graduate_id: profile.id });
      await save('recruitment_saved', {
        id: old?.id ?? crypto.randomUUID(),
        version: (old?.version ?? 0) + 1,
        graduate_id: profile.id,
        job_id: job.id,
        saved: b.saved,
      });
      break;
    }
    default:
      throw new RecruitmentError('missing', 404);
  }
  return { ok: true };
}
