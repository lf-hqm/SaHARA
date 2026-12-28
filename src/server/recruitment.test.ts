import { verifyRecruitmentSchema } from './recruitmentStore.ts';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { Server } from 'node:http';
import express from 'express';
import { createApiRouter } from './apiRouter.ts';
import { db, runWithDemoWorkspace } from './db.ts';
import { signSessionToken, verifySessionToken } from './security.ts';
import type { JobInput, Question } from '../shared/recruitment.ts';

let server: Server, base: string, student: string, employer: string, admin: string, other: string;
const questions: Question[] = [
  { id: 'q-1', type: 'Yes / No', prompt: 'Work in Sabah?', options: [], required: true },
  {
    id: 'q-2',
    type: 'Single choice',
    prompt: 'Preferred shift?',
    options: ['Day', 'Night'],
    required: true,
  },
  { id: 'q-3', type: 'Multiple choice', prompt: 'Skills?', options: ['SQL', 'React'], required: true },
  { id: 'q-4', type: 'Short answer', prompt: 'Describe a project', options: [], required: false },
];
const data: JobInput = {
  title: 'Graduate QA tester',
  category: 'STEM',
  opportunity: 'Entry-level job',
  location: 'Sabah',
  contract: 'Full-time',
  arrangement: 'On-site',
  department: 'Engineering',
  skills: 'Testing',
  qualification: 'Diploma',
  headcount: 2,
  deadline: '2099-12-01',
  start: '',
  duration: '',
  salary: '',
  description: 'Test devices',
  responsibilities: 'Record test results',
  requirements: 'Read diagrams',
  questions,
};
const answers = {
  'q-1': ['Yes'],
  'q-2': ['Day'],
  'q-3': ['SQL', 'React'],
  'q-4': ['Fictional project'],
};
const job = { state: 'Published', version: 0, data };
async function call(token: string, path: string, payload?: unknown, expected = 200) {
  const r = await fetch(base + path, {
    method: payload ? 'POST' : 'GET',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const result = await r.json();
  assert.equal(r.status, expected, path + ' ' + JSON.stringify(result).slice(0, 180));
  return result;
}
const desk = (t: string) => call(t, '/recruitment');
const post = (t: string, p: string, b: unknown, code = 200) => call(t, '/recruitment/' + p, b, code);
async function proof() {
  const { fingerprint, language } = await call(student, '/recruitment/preview?language=en');
  return { fingerprint, language, consent: true, answers, version: 1 };
}
before(async () => {
  for (const key of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'])
    delete process.env[key];
  server = express().use('/api', createApiRouter()).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = 'http://127.0.0.1:' + address.port + '/api';
  const demo = (t: string, role: string) => call(t, '/auth/demo', { role }).then((r) => r.token);
  employer = await demo('', 'employer');
  student = await demo(employer, 'graduate');
  admin = await demo(student, 'cedec_admin');
  const ws = verifySessionToken(employer)!.demo_workspace_id!;
  const alt = {
    id: 'qa-other',
    email: 'company@example.test',
    role: 'employer' as const,
    full_name: 'Fictional employer',
    company_id: 'comp-sabahnet',
  };
  await runWithDemoWorkspace(ws, () =>
    db.createUser({
      ...alt,
      created_at: new Date().toISOString(),
      password_hash: '',
      pdpa_consent: true,
      pdpa_consent_at: null,
    }),
  );
  other = signSessionToken({ ...alt, sub: alt.id, is_demo: true, demo_workspace_id: ws });
});
after(() => server.close());
test('Recruitment requires an authenticated actor, rejects wrong roles and enforces exact input fields', async () => {
  await call('', '/recruitment', undefined, 401);
  const numericTail = 'aaaaaaaa-bbbb-4ccc-8ddd-123456789012';
  await post(student, 'saved', { job: numericTail, saved: true }, 409);
  const blocked = await post(
    employer,
    'jobs',
    { ...job, data: { ...data, description: numericTail } },
    400,
  );
  assert.equal(blocked.code, 'privacy');
  await post(admin, 'jobs', job, 403);
  await post(student, 'jobs', job, 403);
  await post(employer, 'apply', {}, 403);
  await call(employer, '/recruitment/preview?language=en', undefined, 403);
  await post(employer, 'jobs', { ...job, company_id: 'comp-sabahnet' }, 400);
  await post(employer, 'jobs', { ...job, data: { ...data, headcount: 0 } }, 400);
  await post(employer, 'jobs', { ...job, data: { ...data, deadline: '2020-01-01' } }, 400);
  await post(
    employer,
    'jobs',
    { ...job, data: { ...data, questions: [questions[0], questions[0]] } },
    400,
  );
  await post(
    employer,
    'jobs',
    { ...job, data: { ...data, questions: [{ ...questions[0], prompt: 'MyKad number?' }] } },
    400,
  );
});
test('Draft privacy, publish, optimistic updates, close, archive and cross-company ownership', async () => {
  const { id } = await post(employer, 'jobs', { ...job, state: 'Draft' });
  assert.equal((await desk(student)).jobs.length, 0);
  await post(other, 'jobs', { ...job, id, version: 1 }, 404);
  await post(employer, 'jobs', { ...job, id, version: 1 });
  await post(employer, 'jobs', { ...job, id, version: 1 }, 409);
  assert.equal((await desk(student)).jobs[0].id, id);
  assert.equal((await desk(other)).jobs.length, 0);
  await post(employer, 'jobs', { ...job, id, version: 2, state: 'Closed' });
  await post(student, 'apply', { ...(await proof()), job: id, version: 3 }, 409);
  await post(employer, 'jobs', { ...job, id, version: 3, state: 'Archived' });
  assert.equal((await desk(student)).jobs.length, 0);
});
test('Screening validation, consent, concurrent duplicates, snapshots, review, interview, privacy and withdrawal', async () => {
  const { id } = await post(employer, 'jobs', job);
  const payload = { ...(await proof()), job: id };
  await post(student, 'saved', { job: id, saved: true });
  assert.ok((await desk(student)).saved.includes(id));
  for (const patch of [
    { consent: false },
    { answers: {} },
    { answers: { ...answers, 'q-2': ['Night', 'Day'] } },
    { answers: { ...answers, 'q-3': ['Other'] } },
    { answers: { ...answers, x: ['bad'] } },
    { answers: { ...answers, 'q-4': ['a'.repeat(501)] } },
  ]) {
    await post(student, 'apply', { ...payload, ...patch }, 400);
  }
  await post(student, 'apply', { ...payload, fingerprint: 'old' }, 409);
  const results = await Promise.all(
    [1, 2].map(() =>
      fetch(base + '/recruitment/apply', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: {
          Authorization: 'Bearer ' + student,
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const app = (await desk(employer)).applications[0];
  const url = '/recruitment/cv/application/' + app.id;
  await call(student, url, undefined, 403);
  await call(other, url, undefined, 403);
  await call(admin, url, undefined, 403);
  assert.equal((await desk(other)).applications.length, 0);
  const cv = await call(employer, url);
  assert.equal(cv.data.full_name, 'Aisyah Binti Rahman');
  assert.doesNotMatch(
    JSON.stringify(cv),
    /password_hash|professional_references|consent_at|resume_preferences|user_id|profile_photo|graduate_id/,
  );
  await post(employer, 'jobs', { ...job, id, version: 1, data: { ...data, questions: [] } });
  const copy = (await desk(employer)).applications[0];
  assert.deepEqual(copy.data.questions, questions);
  assert.deepEqual(copy.data.answers, answers);
  const update = { id: app.id, version: 1, notes: 'internal only', state: 'Shortlisted' };
  await post(other, 'application', update, 404);
  await post(employer, 'application', { ...update, state: 'Placed' }, 409);
  await post(employer, 'application', update);
  const meeting = {
    mode: 'Online',
    at: '2099-06-01T09:00',
    place: 'https://example.org/session',
    instructions: 'Bring drawings',
  };
  const next = { ...update, version: 2, state: 'Interview scheduled', interview: meeting };
  await post(
    employer,
    'application',
    { ...next, interview: { ...meeting, place: 'javascript:invalid' } },
    400,
  );
  await post(employer, 'application', next);
  const visible = await desk(student);
  assert.doesNotMatch(JSON.stringify(visible), /internal only/);
  assert.deepEqual(visible.applications[0].data.interview, meeting);
  assert.equal((await desk(admin)).applications.length, 0);
  assert.equal((await desk(admin)).metrics.applications, 1);
  await post(student, 'application', { id: app.id, action: 'revoke', version: 3 });
  await call(employer, url, undefined, 403);
  await post(student, 'application', { id: app.id, action: 'withdraw', version: 4 });
  await post(employer, 'application', { ...update, version: 5 }, 409);
  assert.equal((await desk(employer)).applications[0].state, 'Withdrawn');
});
test('Referral-only approval, private employer notes, duplicate handling and revocation', async () => {
  const ref = {
    graduate_id: 'grad-aisyah',
    company_id: 'comp-kibing',
    recommended_position: 'Graduate field inspector',
    cedec_notes: 'Recommended',
  };
  const { demand } = await call(
    employer,
    '/demands',
    {
      job_title: ref.recommended_position,
      required_qualification: 'Diploma',
      expected_intake_date: '2099-03-14',
      technical_skills: ['SQL'],
      opportunity_type: 'Internship',
      workplace_location: 'Tawau',
    },
    201,
  );
  await call(admin, '/referrals', { ...ref, demand_id: demand.id, company_id: 'comp-sabahnet' }, 400);
  const { referral: r } = await call(admin, '/referrals', { ...ref, demand_id: demand.id }, 201);
  assert.equal(r.demand_id, demand.id);
  assert.ok(
    !(await call(student, '/referrals')).referrals.some((x: { demand_id?: string }) => x.demand_id),
  );
  await call(admin, '/referrals', { ...ref, recommended_position: 'GRADUATE FIELD INSPECTOR' }, 409);
  const url = '/recruitment/cv/referral/' + r.id;
  await call(employer, url, undefined, 403);
  const { fingerprint, language } = await proof();
  await post(student, 'referral', {
    id: r.id,
    action: 'share',
    consent: true,
    version: 0,
    language,
    fingerprint,
  });
  assert.equal((await call(employer, url)).fingerprint, fingerprint);
  await call(other, url, undefined, 403);
  await post(employer, 'referral', { id: r.id, version: 1, notes: 'confidential memo' });
  assert.doesNotMatch(JSON.stringify(await desk(student)), /confidential memo/);
  await post(student, 'referral', { id: r.id, action: 'revoke', version: 2 });
  await call(employer, url, undefined, 403);
});
test('Closing a company suspends listings and CV access without preventing revocation', async () => {
  const { id } = await post(employer, 'jobs', job);
  const app = await post(student, 'apply', { job: id, ...(await proof()) });
  const ws = verifySessionToken(student)!.demo_workspace_id!;
  await runWithDemoWorkspace(ws, () =>
    db.updateCompany('comp-kibing', { verification_status: 'revoked' }),
  );
  assert.equal((await desk(student)).jobs.length, 0);
  await post(employer, 'jobs', job, 403);
  await call(employer, '/recruitment/cv/application/' + app.id, undefined, 403);
  await post(student, 'application', { action: 'revoke', id: app.id, version: 1 });
  await runWithDemoWorkspace(ws, () =>
    db.updateCompany('comp-kibing', { verification_status: 'verified' }),
  );
  await call(employer, '/recruitment/cv/application/' + app.id, undefined, 403);
});
test('Workspace isolation, demo reset and session exit', async () => {
  const second = await call('', '/auth/demo', { role: 'employer' });
  assert.equal((await desk(second.token)).jobs.length, 0);
  assert.ok((await desk(employer)).jobs.length > 0);
  await call(employer, '/auth/demo/reset', {});
  assert.equal((await desk(employer)).jobs.length, 0);
  await call(employer, '/auth/logout', {});
  await call(student, '/recruitment', undefined, 401);
});

test('Persistent schema check fails closed for missing tables and can retry after migration', async () => {
  const previous = process.env.SAHARA_RECRUITMENT;
  const fetchBefore = globalThis.fetch;
  const checked = new Set<string>();
  let missing = true;
  try {
    process.env.SAHARA_RECRUITMENT = '1';
    process.env.SUPABASE_URL = 'https://abcdefghijklmnopqrst.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_' + 'xYgC6uA9'.repeat(6);
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      assert.equal(url.searchParams.get('limit'), '0');
      checked.add(url.pathname);
      if (missing && url.pathname.endsWith('/recruitment_jobs'))
        return Response.json({ code: 'PGRST205' }, { status: 404 });
      return Response.json([]);
    };
    await assert.rejects(verifyRecruitmentSchema());
    assert.equal(checked.size, 8);
    missing = false;
    await verifyRecruitmentSchema();
  } finally {
    globalThis.fetch = fetchBefore;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    if (previous === undefined) delete process.env.SAHARA_RECRUITMENT;
    else process.env.SAHARA_RECRUITMENT = previous;
  }
});
