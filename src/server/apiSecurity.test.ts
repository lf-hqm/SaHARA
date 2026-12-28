import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiRouter } from './apiRouter.ts';
import {
  buildSupabaseHeaders,
  classifyPostgrestError,
  cleanEnvValue,
  clearAllDemoWorkspaces,
  createDemoWorkspace,
  db,
  DEMO_WORKSPACE_TTL_MS,
  detectSupabaseKeyType,
  getDemoWorkspaceCount,
  getSupabaseConfigState,
  hasDemoWorkspace,
  pruneExpiredDemoWorkspaces,
} from './db.ts';
import {
  INACTIVE_EXTENDED_PROFILE_FIELDS,
  sanitizeServerLogMessage,
  serializePrivateProfileForOwnerClient,
  verifyPrivateProfileOwnership,
} from './privacySerializers.ts';
import { provisionEmployerAccount, provisionInitialAdmin, ProvisioningError } from './provision.ts';
import {
  checkRateLimit,
  getRateLimitBucketCount,
  hashPassword,
  pruneExpiredRateLimits,
  resetAllRateLimits,
  signSessionToken,
  verifyPassword,
} from './security.ts';

let server: Server;
let baseUrl = '';

const originalSupabaseUrl = process.env.SUPABASE_URL;
const originalSupabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
const originalSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function apiRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    body?: unknown;
    includeCsrf?: boolean;
    headers?: Record<string, string>;
  } = {}
) {
  const { method = 'GET', token, cookie, body, includeCsrf = true, headers = {} } = options;
  const reqHeaders: Record<string, string> = { ...headers };
  if (includeCsrf && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    reqHeaders['X-Requested-With'] = 'XMLHttpRequest';
  }
  if (token) {
    reqHeaders['Authorization'] = `Bearer ${token}`;
  }
  if (cookie) {
    reqHeaders['Cookie'] = cookie;
  }
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
  };
}

before(async () => {
  // Run in isolated in-memory Demo Mode for deterministic API integration tests
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  resetAllRateLimits();

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', createApiRouter());

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (originalSupabaseUrl !== undefined) process.env.SUPABASE_URL = originalSupabaseUrl;
  else delete process.env.SUPABASE_URL;
  if (originalSupabaseSecretKey !== undefined) {
    process.env.SUPABASE_SECRET_KEY = originalSupabaseSecretKey;
  } else {
    delete process.env.SUPABASE_SECRET_KEY;
  }
  if (originalSupabaseKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = originalSupabaseKey;
  else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  resetAllRateLimits();

  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

test('1. Health endpoint and CSRF guard on mutating routes', async () => {
  const health = await apiRequest('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.storage_mode, 'demo_memory');
  assert.equal(health.json.is_demo_mode, true);

  // Mutating request without X-Requested-With / Origin / Bearer must be rejected
  const blocked = await apiRequest('/api/auth/login', {
    method: 'POST',
    includeCsrf: false,
    body: { email: 'aisyah.stem@gmail.com', password: 'Sahara2026!' },
  });
  assert.equal(blocked.status, 403);
});

test('2. Graduate registration enforces validation, PDPA MyKad guard, explicit default consent, and blocks role escalation', async () => {
  // Privilege escalation attempt via role field
  const escalation = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      role: 'cedec_admin',
      full_name: 'Fake Admin',
      email: 'fake.admin@example.com',
      password: 'Password123!',
      account_consent: true,
    },
  });
  assert.equal(escalation.status, 403);

  // MyKad hyphenated and space-separated values rejected
  const mykadHyphen = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      career_summary: 'My IC is 020514-12-5432',
      account_consent: true,
    },
  });
  assert.equal(mykadHyphen.status, 400);

  const mykadSpaces = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      career_summary: 'My IC is 020514 12 5432',
      account_consent: true,
    },
  });
  assert.equal(mykadSpaces.status, 400);

  // Forbidden ic_number key rejected
  const icKey = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      ic_number: '123456',
      account_consent: true,
    },
  });
  assert.equal(icKey.status, 400);

  // Dangerous javascript: portfolio URL rejected
  const badUrl = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      portfolio_url: 'javascript:alert(document.cookie)',
      account_consent: true,
    },
  });
  assert.equal(badUrl.status, 400);

  // Weak password rejected
  const weakPw = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'passwordonly',
      account_consent: true,
    },
  });
  assert.equal(weakPw.status, 400);

  // Missing mandatory account_consent rejected
  const noConsent = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      account_consent: false,
    },
  });
  assert.equal(noConsent.status, 400);

  // Valid graduate registration with +6011 phone number succeeds and defaults employer_preview_consent to false
  const reg = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Binti Karim',
      email: 'nadia.k@example.com',
      password: 'Password123!',
      phone: '+601112345678',
      institution: 'Universiti Malaysia Sabah (UMS)',
      faculty: 'Faculty of Engineering',
      qualification_level: 'Bachelor Degree',
      programme: 'Civil Engineering',
      graduation_year: 2026,
      transcript_status: 'Temporary / Provisional Transcript',
      technical_skills: ['AutoCAD', 'Structural Design'],
      employment_status: 'Looking for STEM/TVET Job',
      preferred_field: 'Civil Engineering',
      preferred_location: 'Kota Kinabalu',
      availability: 'Immediate',
      account_consent: true,
    },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.user.role, 'graduate');
  assert.equal(reg.json.profile.employer_preview_consent, false);
  assert.equal(reg.json.profile.account_consent, true);
  assert.ok(reg.json.token);

  const setCookie = reg.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('HttpOnly'), 'Session cookie must set HttpOnly');
  assert.ok(setCookie.includes('SameSite=Lax'), 'Session cookie must set SameSite=Lax');

  // Duplicate registration returns 409
  const duplicate = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Nadia Duplicate',
      email: 'NADIA.K@EXAMPLE.COM',
      password: 'Password123!',
      account_consent: true,
    },
  });
  assert.equal(duplicate.status, 409);
});

test('3. Authentication, alg:none JWT rejection, cookie auth, logout, and login rate limiting', async () => {
  // Invalid password rejected
  const wrongPw = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'aisyah.stem@gmail.com', password: 'WrongPassword9!' },
  });
  assert.equal(wrongPw.status, 401);

  // Valid login succeeds
  const login = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'aisyah.stem@gmail.com', password: 'Sahara2026!' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.user.role, 'graduate');

  const rawCookie = (login.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(rawCookie.startsWith('sahara_session='));

  // Session works with HttpOnly cookie alone
  const meByCookie = await apiRequest('/api/auth/me', { cookie: rawCookie });
  assert.equal(meByCookie.status, 200);
  assert.ok(meByCookie.json.user);
  assert.equal(meByCookie.json.user.email, 'aisyah.stem@gmail.com');

  // Tampered JWT and alg:none JWT are rejected
  const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const forgedPayload = Buffer.from(
    JSON.stringify({
      sub: 'user-cedec-admin',
      email: 'admin.cedec@ums.edu.my',
      role: 'cedec_admin',
      full_name: 'Forged Admin',
      company_id: null,
      is_demo: true,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString('base64url');
  const forgedToken = `${unsignedHeader}.${forgedPayload}.`;

  const forgedCheck = await apiRequest('/api/graduates', { token: forgedToken });
  assert.equal(forgedCheck.status, 401);

  // Logout clears session cookie
  const logout = await apiRequest('/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  assert.ok((logout.headers.get('set-cookie') || '').includes('Max-Age=0'));

  // Brute-force login rate limiter triggers 429 after 20 failed attempts
  resetAllRateLimits();
  let lastStatus = 0;
  for (let i = 0; i < 21; i++) {
    const attempt = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'bruteforce.target@example.com', password: 'WrongPassword1!' },
    });
    lastStatus = attempt.status;
  }
  assert.equal(lastStatus, 429);
  resetAllRateLimits();
});

test('4. Graduate RBAC: profile/employment updates work, cannot access admin endpoints or other graduates, partner contacts stripped', async () => {
  const gradLogin = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'graduate' },
  });
  assert.equal(gradLogin.status, 200);
  const gradToken = gradLogin.json.token as string;

  // Graduate only sees own profile
  const listGrads = await apiRequest('/api/graduates', { token: gradToken });
  assert.equal(listGrads.status, 200);
  assert.equal(listGrads.json.graduates.length, 1);
  assert.equal(listGrads.json.graduates[0].id, 'grad-aisyah');

  // Graduate updates own profile and employment status
  const updateOwn = await apiRequest('/api/graduates/grad-aisyah', {
    method: 'PATCH',
    token: gradToken,
    body: {
      employment_status: 'Self-Employed / Freelance / Gig Work',
      employer_preview_consent: false,
      career_summary: 'Updated graduate summary for testing.',
    },
  });
  assert.equal(updateOwn.status, 200);
  assert.equal(updateOwn.json.profile.employment_status, 'Self-Employed / Freelance / Gig Work');
  assert.equal(updateOwn.json.profile.employer_preview_consent, false);

  // Graduate CANNOT edit another graduate's profile
  const editOther = await apiRequest('/api/graduates/grad-daniel', {
    method: 'PATCH',
    token: gradToken,
    body: { full_name: 'Hacked Name' },
  });
  assert.equal(editOther.status, 403);

  // Graduate sees only verified partner companies with HR personal contact & internal notes stripped
  const gradCompanies = await apiRequest('/api/companies', { token: gradToken });
  assert.equal(gradCompanies.status, 200);
  assert.ok(gradCompanies.json.companies.length >= 2);
  for (const company of gradCompanies.json.companies) {
    assert.equal(company.verification_status, 'verified');
    assert.equal(company.contact_email, '');
    assert.equal(company.contact_phone, '');
    assert.equal(company.contact_person, '');
    assert.equal(company.safety_scope_notes, '');
  }

  // Graduate CANNOT access any administrator or employer routes
  assert.equal(
    (await apiRequest('/api/companies', { method: 'POST', token: gradToken, body: { name: 'Evil Corp', industry_sector: 'IT', location: 'KK' } })).status,
    403
  );
  assert.equal(
    (await apiRequest('/api/companies/comp-sandakan-agri', { method: 'PATCH', token: gradToken, body: { action: 'approve' } })).status,
    403
  );
  assert.equal(
    (await apiRequest('/api/referrals', { method: 'POST', token: gradToken, body: { graduate_id: 'grad-aisyah', company_id: 'comp-kibing', recommended_position: 'Dev' } })).status,
    403
  );
  assert.equal(
    (await apiRequest('/api/referrals/ref-001', { method: 'PATCH', token: gradToken, body: { status: 'Hired' } })).status,
    403
  );
  assert.equal((await apiRequest('/api/demands', { token: gradToken })).status, 403);
  assert.equal(
    (await apiRequest('/api/demands', { method: 'POST', token: gradToken, body: { job_title: 'Hacker' } })).status,
    403
  );
  assert.equal((await apiRequest('/api/analytics', { token: gradToken })).status, 403);
  assert.equal((await apiRequest('/api/export/csv', { token: gradToken })).status, 403);
});

test('5. Career Centre Admin workflow: consent protection, company verification, unverified referral blocks, and CSV export security', async () => {
  const adminLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin.cedec@ums.edu.my', password: 'Cedec2026!' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  // FIX-09: Career Centre Officer CANNOT modify personal graduate profiles via PATCH or PUT (403)
  const forcedConsent = await apiRequest('/api/graduates/grad-ivan', {
    method: 'PATCH',
    token: adminToken,
    body: {
      employer_preview_consent: true,
      career_summary: 'Officer editorial check note',
    },
  });
  assert.equal(forcedConsent.status, 403);
  const gradsAfterBlockedEdit = await apiRequest('/api/graduates', { token: adminToken });
  assert.equal(gradsAfterBlockedEdit.status, 200);
  const ivanRecord = gradsAfterBlockedEdit.json.graduates.find((g: any) => g.id === 'grad-ivan');
  assert.ok(ivanRecord);
  assert.equal(ivanRecord.employer_preview_consent, false);
  assert.notEqual(ivanRecord.career_summary, 'Officer editorial check note');

  // Admin creates new company (always starts pending)
  const createComp = await apiRequest('/api/companies', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Sabah Precision Robotics Sdn Bhd',
      industry_sector: 'Robotics & Automation',
      location: 'Kota Kinabalu',
      contact_person: 'Encik Hakim',
      contact_email: 'hr@sabahrobotics.my',
      contact_phone: '088-555123',
      verification_status: 'verified', // Must be ignored and forced to pending
    },
  });
  assert.equal(createComp.status, 201);
  assert.equal(createComp.json.company.verification_status, 'pending');
  const newCompanyId = createComp.json.company.id as string;

  // Referral to PENDING company is strictly blocked
  const refPending = await apiRequest('/api/referrals', {
    method: 'POST',
    token: adminToken,
    body: {
      graduate_id: 'grad-aisyah',
      company_id: newCompanyId,
      recommended_position: 'Junior Robotics Engineer',
      cedec_notes: 'Great fit',
    },
  });
  assert.equal(refPending.status, 400);

  // Referral to REVOKED company is strictly blocked
  const refRevoked = await apiRequest('/api/referrals', {
    method: 'POST',
    token: adminToken,
    body: {
      graduate_id: 'grad-aisyah',
      company_id: 'comp-revoked-demo',
      recommended_position: 'General Technician',
    },
  });
  assert.equal(refRevoked.status, 400);

  // Approving company with placeholder LOI ('TBD') fails
  const badApprove = await apiRequest(`/api/companies/${newCompanyId}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      action: 'approve',
      background_checked: true,
      loi_reference: 'TBD',
      reviewed_by: 'Dr. Thara Nair',
      safety_scope_notes: 'SSM checked and verified.',
    },
  });
  assert.equal(badApprove.status, 400);

  // Approving company with complete verification succeeds
  const goodApprove = await apiRequest(`/api/companies/${newCompanyId}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      action: 'approve',
      background_checked: true,
      loi_reference: 'UMS-CEDeC-LOI-2026-099',
      reviewed_by: 'Dr. Thara Nair',
      safety_scope_notes: 'Verified SSM registration and industrial robotics placement scope.',
    },
  });
  assert.equal(goodApprove.status, 200);
  assert.equal(goodApprove.json.company.verification_status, 'verified');

  // MyKad inside referral notes is blocked
  const mykadRef = await apiRequest('/api/referrals', {
    method: 'POST',
    token: adminToken,
    body: {
      graduate_id: 'grad-aisyah',
      company_id: newCompanyId,
      recommended_position: 'Junior Robotics Engineer',
      cedec_notes: 'Candidate IC 020514-12-5432 verified',
    },
  });
  assert.equal(mykadRef.status, 400);

  // Referral to newly VERIFIED company succeeds
  const goodRef = await apiRequest('/api/referrals', {
    method: 'POST',
    token: adminToken,
    body: {
      graduate_id: 'grad-aisyah',
      company_id: newCompanyId,
      recommended_position: 'Junior Robotics Engineer',
      cedec_notes: 'Recommended based on software and hardware integration FYP.',
    },
  });
  assert.equal(goodRef.status, 201);
  assert.equal(goodRef.json.referral.status, 'Referred');

  // Revoking company requires a reason
  const badRevoke = await apiRequest(`/api/companies/${newCompanyId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { action: 'revoke', revocation_reason: 'no' },
  });
  assert.equal(badRevoke.status, 400);

  const goodRevoke = await apiRequest(`/api/companies/${newCompanyId}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      action: 'revoke',
      revocation_reason: 'LOI suspended pending workplace safety renewal.',
      reviewed_by: 'Dr. Thara Nair',
    },
  });
  assert.equal(goodRevoke.status, 200);
  assert.equal(goodRevoke.json.company.verification_status, 'revoked');

  // CSV export succeeds, neutralizes formula injection, and deduplicates
  const formulaGrad = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: '=HYPERLINK("http://evil.test")',
      email: 'formula.test@example.com',
      password: 'Password123!',
      account_consent: true,
    },
  });
  assert.equal(formulaGrad.status, 201);

  const csvRes = await apiRequest('/api/export/csv', { token: adminToken });
  assert.equal(csvRes.status, 200);
  assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
  assert.ok(csvRes.text.includes(`"'=HYPERLINK(""http://evil.test"")"`));

  // Admin demand status update rejects invalid status and accepts valid DemandStatus
  const badDemandStatus = await apiRequest('/api/demands/dem-001', {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'InvalidStatus' },
  });
  assert.equal(badDemandStatus.status, 400);

  const updateDemand = await apiRequest('/api/demands/dem-001', {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Fulfilled' },
  });
  assert.equal(updateDemand.status, 200);
  assert.equal(updateDemand.json.demand.status, 'Fulfilled');
});

test('6. Employer isolation and revoked-company access restrictions', async () => {
  const empLogin = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'employer' },
  });
  assert.equal(empLogin.status, 200);
  const empToken = empLogin.json.token as string;

  const adminLogin = await apiRequest('/api/auth/demo', {
    method: 'POST',
    token: empToken,
    body: { role: 'cedec_admin', fresh: false },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  // Employer sees ONLY own company (comp-kibing)
  const empCompanies = await apiRequest('/api/companies', { token: empToken });
  assert.equal(empCompanies.status, 200);
  assert.equal(empCompanies.json.companies.length, 1);
  assert.equal(empCompanies.json.companies[0].id, 'comp-kibing');

  // Employer sees ONLY own company referrals (never ref-003 belonging to comp-sabahnet)
  const empRefs = await apiRequest('/api/referrals', { token: empToken });
  assert.equal(empRefs.status, 200);
  assert.ok(empRefs.json.referrals.every((r: any) => r.company_id === 'comp-kibing'));
  assert.ok(!empRefs.json.referrals.some((r: any) => r.id === 'ref-003'));

  // Employer CANNOT update another company's referral (ref-003)
  const crossRefUpdate = await apiRequest('/api/referrals/ref-003', {
    method: 'PATCH',
    token: empToken,
    body: { status: 'Hired', employer_notes: 'Unauthorized update' },
  });
  assert.equal(crossRefUpdate.status, 403);

  // Employer CAN update own company's referral (ref-001)
  const ownRefUpdate = await apiRequest('/api/referrals/ref-001', {
    method: 'PATCH',
    token: empToken,
    body: { status: 'Interview Scheduled', employer_notes: 'Confirmed Friday 10 AM interview.' },
  });
  assert.equal(ownRefUpdate.status, 200);
  assert.equal(ownRefUpdate.json.referral.status, 'Interview Scheduled');

  // Employer sees ONLY own company demands; cannot spoof another company_id on POST
  const empDemands = await apiRequest('/api/demands', { token: empToken });
  assert.equal(empDemands.status, 200);
  assert.ok(empDemands.json.demands.every((d: any) => d.company_id === 'comp-kibing'));

  const spoofedDemand = await apiRequest('/api/demands', {
    method: 'POST',
    token: empToken,
    body: {
      company_id: 'comp-sabahnet', // Must be ignored and forced to comp-kibing
      job_title: 'Solar Plant Maintenance Technician',
      headcount: 3,
      required_qualification: 'TVET Diploma',
      technical_skills: ['PLC', 'Electrical Maintenance'],
      expected_intake_date: '2027-03-01',
    },
  });
  assert.equal(spoofedDemand.status, 201);
  assert.equal(spoofedDemand.json.demand.company_id, 'comp-kibing');

  // Employer CANNOT change demand status directly (admin only)
  const empPatchDemand = await apiRequest('/api/demands/dem-001', {
    method: 'PATCH',
    token: empToken,
    body: { status: 'Closed' },
  });
  assert.equal(empPatchDemand.status, 403);

  // Employer Phase 2 talent preview ONLY returns consented graduates with masked contact info
  const preview = await apiRequest('/api/graduates', { token: empToken });
  assert.equal(preview.status, 200);
  assert.ok(preview.json.graduates.length >= 1);
  for (const grad of preview.json.graduates) {
    assert.equal(grad.employer_preview_consent, true);
    assert.match(grad.full_name, /^Candidate #[0-9A-F]{6}$/);
    assert.match(grad.id, /^preview-[0-9a-f]{16}$/);
    assert.equal(grad.email, '', 'Email must be blank in employer preview');
    assert.equal(grad.phone, '', 'Phone must be blank in employer preview');
    assert.equal(grad.portfolio_url, '');
  }
  assert.ok(!preview.json.graduates.some((g: any) => g.id === 'grad-ivan'));

  // Employer analytics only returns employer_summary (not institutional analytics) and cannot export CSV
  const empAnalytics = await apiRequest('/api/analytics', { token: empToken });
  assert.equal(empAnalytics.status, 200);
  assert.ok(empAnalytics.json.employer_summary);
  assert.equal(empAnalytics.json.analytics, undefined);
  assert.equal((await apiRequest('/api/export/csv', { token: empToken })).status, 403);

  // Revoking employer's company immediately blocks preview, strips referral contact details, and blocks writes
  const revokeKibing = await apiRequest('/api/companies/comp-kibing', {
    method: 'PATCH',
    token: adminToken,
    body: {
      action: 'revoke',
      revocation_reason: 'Temporary compliance hold for security verification test.',
      reviewed_by: 'Dr. Thara Nair',
    },
  });
  assert.equal(revokeKibing.status, 200);

  const revokedPreview = await apiRequest('/api/graduates', { token: empToken });
  assert.equal(revokedPreview.status, 200);
  assert.equal(revokedPreview.json.graduates.length, 0);

  const revokedRefs = await apiRequest('/api/referrals', { token: empToken });
  assert.equal(revokedRefs.status, 200);
  for (const ref of revokedRefs.json.referrals) {
    assert.equal(ref.graduate_email, undefined);
    assert.equal(ref.graduate_phone, undefined);
  }

  const revokedRefPatch = await apiRequest('/api/referrals/ref-001', {
    method: 'PATCH',
    token: empToken,
    body: { status: 'Hired' },
  });
  assert.equal(revokedRefPatch.status, 403);

  const revokedDemandPost = await apiRequest('/api/demands', {
    method: 'POST',
    token: empToken,
    body: { job_title: 'Should Be Blocked', headcount: 1 },
  });
  assert.equal(revokedDemandPost.status, 403);
});

test('7. Fail-closed Supabase mode: health returns 503, unscoped demo tokens rejected, normal login never falls back to demo, while isolated demo workspace remains strictly sandboxed', async () => {
  // Mint an unscoped legacy-style demo token (no demo_workspace_id)
  const unscopedDemoToken = signSessionToken({
    sub: 'user-cedec-admin',
    email: 'admin.cedec@ums.edu.my',
    role: 'cedec_admin',
    full_name: 'Dr. Thara Nair',
    company_id: null,
    is_demo: true,
  });

  // Switch environment to Supabase-configured mode (pointing to an unreachable endpoint to test genuine health + fail-closed behavior)
  process.env.SUPABASE_URL = 'http://127.0.0.1:1';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_unreachable_server_key_12345';

  try {
    const health = await apiRequest('/api/health');
    assert.equal(health.status, 503);
    assert.equal(health.json.ok, false);
    assert.equal(health.json.database_status, 'supabase_unavailable');
    assert.equal(health.json.storage_mode, 'supabase');
    assert.equal(health.json.is_demo_mode, false);
    assert.equal(health.json.schema_ready, false);

    // An unscoped demo JWT (missing valid demo_workspace_id) MUST be rejected (401) in persistent storage mode
    const crossMode = await apiRequest('/api/graduates', { token: unscopedDemoToken });
    assert.equal(crossMode.status, 401);

    // Real account login MUST fail closed (503) rather than falling back to in-memory demo accounts
    const loginFailClosed = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin.cedec@ums.edu.my', password: 'Cedec2026!' },
    });
    assert.equal(loginFailClosed.status, 503);

    // Launching an isolated demo workspace succeeds cleanly and stays strictly inside its fictional memory store
    const isolatedDemo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'cedec_admin', fresh: true },
    });
    assert.equal(isolatedDemo.status, 200);
    assert.equal(isolatedDemo.json.user.is_demo, true);
    const demoGrads = await apiRequest('/api/graduates', { token: isolatedDemo.json.token });
    assert.equal(demoGrads.status, 200);
    assert.ok(demoGrads.json.graduates.length >= 1);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    clearAllDemoWorkspaces();
  }
});

test('8. Supabase key format handling (sb_secret_ vs legacy JWT), quote stripping, cross-project ref guard, and fail-closed invalid_credentials state', async () => {
  const sampleSecret = 'sb_secret_AbCdEf1234567890_realformat';
  const sampleJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwicmVmIjoicHJvanJlZiJ9.signatureToken123';
  const sampleAnonJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signatureToken123';
  const wrongProjectJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwicmVmIjoib3RoZXJwcm9qIn0.signatureToken123';

  assert.equal(cleanEnvValue('  "sb_secret_1234567890abcdef"  '), 'sb_secret_1234567890abcdef');
  assert.equal(cleanEnvValue("'https://projref.supabase.co'"), 'https://projref.supabase.co');

  assert.equal(detectSupabaseKeyType(sampleSecret), 'secret');
  assert.equal(detectSupabaseKeyType(sampleJwt), 'legacy_jwt');
  assert.equal(detectSupabaseKeyType(sampleAnonJwt), 'publishable');
  assert.equal(detectSupabaseKeyType('sb_publishable_1234567890abcdef'), 'publishable');
  assert.equal(detectSupabaseKeyType('MY_SUPABASE_SECRET_KEY'), 'invalid');

  // Verify HTTP 401/403 error classification does NOT blindly treat PostgreSQL 42501 as invalid credentials
  assert.equal(
    classifyPostgrestError(401, { code: '42501', message: 'permission denied for table users' }),
    'insufficient_permissions'
  );
  assert.equal(
    classifyPostgrestError(403, { code: '42501', message: 'permission denied for schema public' }),
    'insufficient_permissions'
  );
  assert.equal(
    classifyPostgrestError(401, { message: 'Invalid API key' }),
    'invalid_credentials'
  );
  assert.equal(
    classifyPostgrestError(406, { code: 'PGRST106', message: 'The schema must be one of the following: api' }),
    'data_api_schema'
  );
  assert.equal(
    classifyPostgrestError(404, { code: 'PGRST205', message: 'Could not find the table' }),
    'missing_schema'
  );

  // Modern sb_secret_ key MUST send ONLY apikey header (NEVER Authorization: Bearer)
  const secretHeaders = buildSupabaseHeaders({ key: sampleSecret, keyType: 'secret' });
  assert.equal(secretHeaders.apikey, sampleSecret);
  assert.equal(secretHeaders.Authorization, undefined);

  // Legacy JWT key MUST send BOTH apikey and Authorization: Bearer
  const legacyHeaders = buildSupabaseHeaders({ key: sampleJwt, keyType: 'legacy_jwt' });
  assert.equal(legacyHeaders.apikey, sampleJwt);
  assert.equal(legacyHeaders.Authorization, `Bearer ${sampleJwt}`);

  // Preference order: SUPABASE_SECRET_KEY wins when both are set, even with accidental surrounding quotes
  const bothState = getSupabaseConfigState({
    SUPABASE_URL: ' "https://projref.supabase.co" ',
    SUPABASE_SECRET_KEY: `'${sampleSecret}'`,
    SUPABASE_SERVICE_ROLE_KEY: sampleJwt,
  });
  assert.equal(bothState.state, 'supabase');
  if (bothState.state === 'supabase') {
    assert.equal(bothState.config.keySource, 'SUPABASE_SECRET_KEY');
    assert.equal(bothState.config.keyType, 'secret');
    assert.equal(bothState.config.url, 'https://projref.supabase.co');
    assert.equal(bothState.config.hasConflictingLegacyKey, true);
  }

  // Cross-project legacy JWT ref mismatch MUST fail closed as configuration_error
  const wrongProjectState = getSupabaseConfigState({
    SUPABASE_URL: 'https://projref.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: wrongProjectJwt,
  });
  assert.equal(wrongProjectState.state, 'configuration_error');

  // Incomplete or publishable configuration MUST produce invalid_credentials and NEVER fall back to demo_memory
  process.env.SUPABASE_URL = 'https://projref.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_publishable_wrong_client_key_123456';
  try {
    const health = await apiRequest('/api/health');
    assert.equal(health.status, 503);
    assert.equal(health.json.ok, false);
    assert.equal(health.json.database_status, 'invalid_credentials');
    assert.equal(health.json.storage_mode, 'configuration_error');
    assert.equal(health.json.is_demo_mode, false);

    // Database access for real accounts MUST fail closed with 503
    const loginBlocked = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'aisyah.stem@gmail.com', password: 'Sahara2026!' },
    });
    assert.equal(loginBlocked.status, 503);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

interface MockPostgrestState {
  tables: Record<string, any[]>;
  rpcEnabled: boolean;
  failProfileInsert: boolean;
  failUserInsert: boolean;
  simulatePrivateInsertConflictOnce: boolean;
  simulatePrivateInsertConflictFutureVersionOnce: boolean;
  onBeforePrivatePatch: ((rows: any[], query: URLSearchParams) => void) | null;
  missingTables: Set<string>;
  rejectAuth: boolean;
  denyPermissions42501: boolean;
  lastHeaders: Record<string, string | string[] | undefined>;
  requestLog: Array<{ method: string; path: string; search: string; body?: any }>;
}

async function startMockPostgrestServer(): Promise<{
  url: string;
  state: MockPostgrestState;
  close: () => Promise<void>;
}> {
  const state: MockPostgrestState = {
    tables: {
      users: [],
      graduate_profiles: [],
      graduate_private_profiles: [],
      companies: [],
      referrals: [],
      employer_demands: [],
    },
    rpcEnabled: true,
    failProfileInsert: false,
    failUserInsert: false,
    simulatePrivateInsertConflictOnce: false,
    simulatePrivateInsertConflictFutureVersionOnce: false,
    onBeforePrivatePatch: null,
    missingTables: new Set<string>(),
    rejectAuth: false,
    denyPermissions42501: false,
    lastHeaders: {},
    requestLog: [] as Array<{ method: string; path: string; search: string; body?: any }>,
  };

  const readJsonBody = (req: http.IncomingMessage): Promise<any> =>
    new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
      });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : null);
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });

  const mockServer = http.createServer(async (req, res) => {
    state.lastHeaders = req.headers;
    if (state.rejectAuth) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Invalid API key' }));
      return;
    }
    if (state.denyPermissions42501) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: '42501', message: 'permission denied for table users' }));
      return;
    }

    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const path = parsedUrl.pathname.replace(/^\/rest\/v1\//, '');
    const method = (req.method || 'GET').toUpperCase();
    state.requestLog.push({ method, path, search: parsedUrl.search });

    if (path === 'rpc/register_graduate_atomic' && method === 'POST') {
      if (!state.rpcEnabled) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'PGRST202', message: 'Function not found' }));
        return;
      }
      const body = await readJsonBody(req);
      const user = body.p_user;
      const profile = body.p_profile;
      if (state.tables.users.some((u) => u.email.toLowerCase() === String(user.email).toLowerCase())) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: '23505', message: 'duplicate key value' }));
        return;
      }
      state.tables.users.push(user);
      state.tables.graduate_profiles.push(profile);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ user, profile }));
      return;
    }

    if (state.missingTables.has(path) || !state.tables[path]) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'PGRST205', message: `Table ${path} not found` }));
      return;
    }

    const rows = state.tables[path];

    const filterRows = () => {
      let filtered = [...rows];
      for (const [k, v] of parsedUrl.searchParams.entries()) {
        if (k === 'select' || k === 'order' || k === 'limit' || k === 'on_conflict') continue;
        if (v.startsWith('eq.')) {
          const target = v.slice(3);
          filtered = filtered.filter((r) => String(r[k]) === target);
        }
      }
      const limit = parsedUrl.searchParams.get('limit');
      if (limit !== null) {
        filtered = filtered.slice(0, Number(limit));
      }
      return filtered;
    };

    if (method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(filterRows()));
      return;
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      if (path === 'users' && state.failUserInsert) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Simulated user insert failure' }));
        return;
      }
      if (path === 'graduate_profiles' && state.failProfileInsert) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Simulated profile insert failure' }));
        return;
      }
      if (path === 'users' && rows.some((u) => u.email.toLowerCase() === String(body.email).toLowerCase())) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: '23505', message: 'duplicate key' }));
        return;
      }
      if (
        path === 'graduate_private_profiles' &&
        state.simulatePrivateInsertConflictFutureVersionOnce
      ) {
        state.simulatePrivateInsertConflictFutureVersionOnce = false;
        if (!rows.some((r) => r.graduate_id === body.graduate_id)) {
          rows.push({
            graduate_id: body.graduate_id,
            user_id: body.user_id,
            professional_references: [],
            profile_photo_path: null,
            resume_preferences: {
              schema_version: 2,
              template_id: 'stem_technical',
              concurrent_v2_sentinel: 'preserve_on_23505',
            },
            updated_at: '2026-12-30T14:00:00.000Z',
          });
        }
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint' })
        );
        return;
      }
      if (path === 'graduate_private_profiles' && state.simulatePrivateInsertConflictOnce) {
        state.simulatePrivateInsertConflictOnce = false;
        // Simulate a concurrent writer creating the private row with photo & resume_preferences first
        if (!rows.some((r) => r.graduate_id === body.graduate_id)) {
          rows.push({
            graduate_id: body.graduate_id,
            user_id: body.user_id,
            professional_references: [],
            profile_photo_path: `graduates/${body.graduate_id}/concurrent-photo.webp`,
            resume_preferences: { schema_version: 1, template_id: 'modern' },
            updated_at: '2026-12-20T00:00:00.000Z',
          });
        }
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint' }));
        return;
      }
      if (path === 'graduate_profiles') {
        const idx = rows.findIndex((g) => g.user_id === body.user_id || g.id === body.id);
        if (idx >= 0) rows[idx] = body;
        else rows.push(body);
      } else {
        rows.push(body);
      }
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([body]));
      return;
    }

    if (method === 'PATCH') {
      const body = await readJsonBody(req);
      if (path === 'graduate_private_profiles' && state.onBeforePrivatePatch) {
        const hook = state.onBeforePrivatePatch;
        state.onBeforePrivatePatch = null;
        hook(rows, parsedUrl.searchParams);
      }
      const eqFilters: Array<[string, string]> = [];
      for (const [k, v] of parsedUrl.searchParams.entries()) {
        if (k === 'select' || k === 'order' || k === 'limit' || k === 'on_conflict') continue;
        if (v.startsWith('eq.')) {
          eqFilters.push([k, v.slice(3)]);
        }
      }
      const idx = rows.findIndex((r) => eqFilters.every(([k, target]) => String(r[k]) === target));
      if (idx < 0) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([]));
        return;
      }
      rows[idx] = { ...rows[idx], ...body };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([rows[idx]]));
      return;
    }

    if (method === 'DELETE') {
      const idFilter = parsedUrl.searchParams.get('id');
      const targetId = idFilter?.startsWith('eq.') ? idFilter.slice(3) : '';
      state.tables[path] = rows.filter((r) => String(r.id) !== targetId);
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(405);
    res.end();
  });

  await new Promise<void>((resolve) => {
    mockServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = mockServer.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${addr.port}`,
    state,
    close: () =>
      new Promise<void>((resolve, reject) => {
        mockServer.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

test('9. Mock Supabase PostgREST: health states, modern sb_secret_ headers, atomic registration RPC + compensating rollback, and persistent workflow', async () => {
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_live_mock_verification_key_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    // 9a. Connected & schema ready
    const healthy = await apiRequest('/api/health');
    assert.equal(healthy.status, 200);
    assert.equal(healthy.json.ok, true);
    assert.equal(healthy.json.database_status, 'supabase_connected');
    assert.equal(healthy.json.schema_ready, true);
    assert.equal(healthy.json.is_demo_mode, false);
    assert.equal(healthy.json.checks.key_type, 'secret');
    // Confirm modern sb_secret_ key was NOT sent as Authorization: Bearer
    assert.equal(mock.state.lastHeaders.apikey, 'sb_secret_live_mock_verification_key_12345');
    assert.equal(mock.state.lastHeaders.authorization, undefined);

    // 9b. Missing table detected truthfully as missing_schema
    mock.state.missingTables.add('employer_demands');
    const missingSchema = await apiRequest('/api/health');
    assert.equal(missingSchema.status, 503);
    assert.equal(missingSchema.json.ok, false);
    assert.equal(missingSchema.json.database_status, 'missing_schema');
    assert.deepEqual(missingSchema.json.checks.missing_tables, ['employer_demands']);
    mock.state.missingTables.clear();

    // 9c. HTTP 401 with PostgreSQL 42501 is classified as insufficient_permissions (NOT invalid_credentials!)
    mock.state.denyPermissions42501 = true;
    const permFail = await apiRequest('/api/health');
    assert.equal(permFail.status, 503);
    assert.equal(permFail.json.database_status, 'insufficient_permissions');
    assert.equal(permFail.json.checks.authenticated, true);
    assert.equal(permFail.json.checks.permissions_ok, false);
    assert.equal(permFail.json.checks.denied_tables.length, 5);
    mock.state.denyPermissions42501 = false;

    // 9d. Rejected API key produces invalid_credentials
    mock.state.rejectAuth = true;
    const authFail = await apiRequest('/api/health');
    assert.equal(authFail.status, 503);
    assert.equal(authFail.json.database_status, 'invalid_credentials');
    assert.equal(authFail.json.checks.authenticated, false);
    mock.state.rejectAuth = false;

    // 9d. Atomic graduate registration via transactional RPC succeeds cleanly
    const regRpc = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Farah Liyana',
        email: 'farah.liyana@example.my',
        password: 'Password123!',
        institution: 'Universiti Malaysia Sabah (UMS)',
        programme: 'Software Engineering',
        graduation_year: 2026,
        technical_skills: ['TypeScript', 'PostgreSQL'],
        employment_status: 'Looking for STEM/TVET Job',
        account_consent: true,
      },
    });
    assert.equal(regRpc.status, 201);
    assert.equal(mock.state.tables.users.length, 1);
    assert.equal(mock.state.tables.graduate_profiles.length, 1);
    assert.equal(regRpc.json.profile.employer_preview_consent, false);

    // 9e. Fallback compensating rollback when RPC is absent AND profile insert fails -> ZERO orphaned users!
    mock.state.rpcEnabled = false;
    mock.state.failProfileInsert = true;
    const failedReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Orphan Prevention Test',
        email: 'orphan.test@example.my',
        password: 'Password123!',
        account_consent: true,
      },
    });
    assert.equal(failedReg.status, 503);
    assert.equal(
      mock.state.tables.users.length,
      1,
      'Failed profile insert MUST roll back newly created user row so no orphan account remains'
    );
    mock.state.failProfileInsert = false;
    mock.state.rpcEnabled = true;

    // 9f. Graduate login + profile & employment status persistence round-trip
    const login = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'farah.liyana@example.my', password: 'Password123!' },
    });
    assert.equal(login.status, 200);
    const gradToken = login.json.token as string;
    const gradId = regRpc.json.profile.id as string;

    const patchProfile = await apiRequest(`/api/graduates/${gradId}`, {
      method: 'PATCH',
      token: gradToken,
      body: {
        employment_status: 'Working in Field',
        employer_preview_consent: true,
        career_summary: 'Persisted through Supabase PostgREST layer.',
      },
    });
    assert.equal(patchProfile.status, 200);
    assert.equal(mock.state.tables.graduate_profiles[0].employment_status, 'Working in Field');
    assert.equal(mock.state.tables.graduate_profiles[0].employer_preview_consent, true);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await mock.close();
  }
});

test('10. Secure server-side admin and employer provisioning safeguards', async () => {
  // 10a. Provisioning MUST refuse to run in Demo Mode
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  await assert.rejects(
    () =>
      provisionInitialAdmin({
        email: 'officer@ums.edu.my',
        full_name: 'Dr. Officer',
        password: 'StrongPassword9!',
      }),
    ProvisioningError
  );

  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_provision_test_key_12345678';

  try {
    // 10b. Provision initial admin once
    const admin = await provisionInitialAdmin({
      email: 'cedec.lead@ums.edu.my',
      full_name: 'Dr. Aminah Yusuf',
      password: 'AdminPassword2026!',
    });
    assert.equal(admin.role, 'cedec_admin');
    assert.equal(mock.state.tables.users.length, 1);
    assert.ok(verifyPassword('AdminPassword2026!', mock.state.tables.users[0].password_hash));

    // 10c. Second initial admin bootstrap blocked by one-time guard unless allowAdditionalAdmin=true
    await assert.rejects(
      () =>
        provisionInitialAdmin({
          email: 'second.officer@ums.edu.my',
          full_name: 'Encik Razak',
          password: 'SecondPassword2026!',
        }),
      ProvisioningError
    );

    // 10d. Never promotes an existing graduate account
    const regGrad = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Student Account',
        email: 'student.grad@example.my',
        password: 'Password123!',
        account_consent: true,
      },
    });
    assert.equal(regGrad.status, 201);

    await assert.rejects(
      () =>
        provisionInitialAdmin({
          email: 'student.grad@example.my',
          full_name: 'Promoted Student',
          password: 'NewPassword2026!',
          allowAdditionalAdmin: true,
        }),
      ProvisioningError
    );

    // 10e. Employer provisioning creates company as PENDING (never auto-verified) and links company_id
    const empProvision = await provisionEmployerAccount({
      email: 'hr@kinabalu-tech.my',
      full_name: 'Puan Mei Ling',
      password: 'EmployerPass2026!',
      new_company: {
        name: 'Kinabalu Microelectronics Sdn Bhd',
        industry_sector: 'Semiconductor & Electronics',
        location: 'Kota Kinabalu Industrial Park',
        contact_person: 'Puan Mei Ling',
        contact_email: 'hr@kinabalu-tech.my',
        contact_phone: '088-445566',
      },
    });
    assert.equal(empProvision.user.role, 'employer');
    assert.equal(empProvision.company.verification_status, 'pending');
    assert.equal(empProvision.user.company_id, empProvision.company.id);
    assert.equal(mock.state.tables.companies[0].background_checked, false);

    // 10f. End-to-end check: provisioned admin logs in, verifies company, sends referral; employer logs in and submits demand
    const adminLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'cedec.lead@ums.edu.my', password: 'AdminPassword2026!' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    // Referral blocked while company is still pending
    const blockedRef = await apiRequest('/api/referrals', {
      method: 'POST',
      token: adminToken,
      body: {
        graduate_id: regGrad.json.profile.id,
        company_id: empProvision.company.id,
        recommended_position: 'Test Engineer',
      },
    });
    assert.equal(blockedRef.status, 400);

    // Admin approves company with valid LOI
    const approved = await apiRequest(`/api/companies/${empProvision.company.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        action: 'approve',
        background_checked: true,
        loi_reference: 'UMS-CEDeC-LOI-2026-201',
        reviewed_by: 'Dr. Aminah Yusuf',
        safety_scope_notes: 'SSM verified.',
      },
    });
    assert.equal(approved.status, 200);

    // Referral now succeeds
    const createdRef = await apiRequest('/api/referrals', {
      method: 'POST',
      token: adminToken,
      body: {
        graduate_id: regGrad.json.profile.id,
        company_id: empProvision.company.id,
        recommended_position: 'Test Engineer',
      },
    });
    assert.equal(createdRef.status, 201);

    // Provisioned employer logs in and submits hiring request
    const empLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'hr@kinabalu-tech.my', password: 'EmployerPass2026!' },
    });
    assert.equal(empLogin.status, 200);
    const empDemand = await apiRequest('/api/demands', {
      method: 'POST',
      token: empLogin.json.token,
      body: {
        job_title: 'Graduate Test Engineer',
        headcount: 2,
        required_qualification: 'Bachelor Degree',
        technical_skills: ['Instrumentation'],
        expected_intake_date: '2027-06-01',
      },
    });
    assert.equal(empDemand.status, 201);
    assert.equal(empDemand.json.demand.company_id, empProvision.company.id);

    // 10g. Employer provisioning rolls back newly created company if user insert fails
    mock.state.failUserInsert = true;
    const companiesBefore = mock.state.tables.companies.length;
    await assert.rejects(() =>
      provisionEmployerAccount({
        email: 'rollback.hr@example.my',
        full_name: 'Rollback HR',
        password: 'EmployerPass2026!',
        new_company: {
          name: 'Rollback Test Corp',
          industry_sector: 'Testing',
          location: 'KK',
          contact_person: 'Rollback HR',
          contact_email: 'rollback.hr@example.my',
        },
      })
    );
    assert.equal(
      mock.state.tables.companies.length,
      companiesBefore,
      'Failed employer user insert MUST roll back newly created company row'
    );
    mock.state.failUserInsert = false;
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await mock.close();
  }
});

test('11. Rate limiter resists client-controlled forwarding header spoofing and prunes expired buckets', async () => {
  resetAllRateLimits();

  // Attempt to bypass login rate limiting by rotating X-Forwarded-For, X-Real-IP, and Forwarded headers
  let loginStatus = 0;
  let retryAfter = '';
  for (let i = 0; i < 21; i++) {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      headers: {
        'X-Forwarded-For': `203.0.113.${i + 1}`,
        'X-Real-IP': `198.51.100.${i + 1}`,
        Forwarded: `for=192.0.2.${i + 1}`,
      },
      body: { email: 'spoof.target@example.my', password: 'WrongPassword1!' },
    });
    loginStatus = res.status;
    retryAfter = res.headers.get('retry-after') || '';
  }
  assert.equal(loginStatus, 429);
  assert.ok(Number(retryAfter) >= 1, '429 response must include Retry-After header');

  // Attempt to bypass registration rate limiting by spoofing X-Forwarded-For headers
  resetAllRateLimits();
  let regStatus = 0;
  for (let i = 0; i < 16; i++) {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      headers: {
        'X-Forwarded-For': `198.51.100.${i + 10}`,
        'X-Real-IP': `203.0.113.${i + 10}`,
      },
      body: { full_name: 'A', email: 'bad', password: 'short' },
    });
    regStatus = res.status;
  }
  assert.equal(regStatus, 429);

  // Verify expired buckets are cleaned up deterministically
  resetAllRateLimits();
  const baseTime = 1_700_000_000_000;
  checkRateLimit('temp-key-1', 5, 1000, baseTime);
  checkRateLimit('temp-key-2', 5, 1000, baseTime);
  assert.equal(getRateLimitBucketCount(), 2);
  const removed = pruneExpiredRateLimits(baseTime + 2000);
  assert.equal(removed, 2);
  assert.equal(getRateLimitBucketCount(), 0);
  resetAllRateLimits();
});

test('12. Per-visitor isolated demo workspaces coexist safely with live Supabase: zero DB leakage, cross-role continuity, reset isolation, and exit cleanup', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_live_demo_isolation_key_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    // 12a. Register a REAL graduate in Supabase
    const realReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Real Supabase Graduate',
        email: 'real.supabase.grad@example.my',
        password: 'RealPassword2026!',
        institution: 'Universiti Malaysia Sabah (UMS)',
        programme: 'Data Science',
        graduation_year: 2026,
        account_consent: true,
      },
    });
    assert.equal(realReg.status, 201);
    assert.equal(realReg.json.user.is_demo, false);
    const realToken = realReg.json.token as string;
    assert.equal(mock.state.tables.users.length, 1);
    assert.equal(mock.state.tables.referrals.length, 0);

    // 12b. Visitor A launches Career Centre Officer demo -> strictly isolated from live Supabase
    const visitorAOfficer = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'cedec_admin', fresh: true },
    });
    assert.equal(visitorAOfficer.status, 200);
    assert.equal(visitorAOfficer.json.user.is_demo, true);
    const visitorAToken = visitorAOfficer.json.token as string;

    // Health endpoint MUST still report live Supabase connected (is_demo_mode: false)
    const healthDuringDemo = await apiRequest('/api/health');
    assert.equal(healthDuringDemo.status, 200);
    assert.equal(healthDuringDemo.json.database_status, 'supabase_connected');
    assert.equal(healthDuringDemo.json.is_demo_mode, false);

    // Visitor A MUST NOT see the real Supabase graduate
    const demoGradsA = await apiRequest('/api/graduates', { token: visitorAToken });
    assert.equal(demoGradsA.status, 200);
    assert.ok(
      !demoGradsA.json.graduates.some((g: any) => g.email === 'real.supabase.grad@example.my'),
      'Demo workspace must never expose real Supabase graduate records'
    );

    // Visitor A creates a new referral inside Workspace A
    const newRefA = await apiRequest('/api/referrals', {
      method: 'POST',
      token: visitorAToken,
      body: {
        graduate_id: 'grad-aisyah',
        company_id: 'comp-kibing',
        recommended_position: 'Isolated Workspace Solar Analyst',
        cedec_notes: 'Created inside Visitor A workspace only.',
      },
    });
    assert.equal(newRefA.status, 201);
    // Live Supabase referrals table MUST remain completely untouched (0 rows)
    assert.equal(mock.state.tables.referrals.length, 0);

    // 12c. Visitor A switches role to Graduate -> preserves Workspace A so the new referral is visible!
    const visitorAGrad = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: visitorAToken,
      body: { role: 'graduate', fresh: false },
    });
    assert.equal(visitorAGrad.status, 200);
    assert.equal(visitorAGrad.json.user.role, 'graduate');
    assert.equal(visitorAGrad.json.user.is_demo, true);
    const visitorAGradToken = visitorAGrad.json.token as string;

    const gradRefsA = await apiRequest('/api/referrals', { token: visitorAGradToken });
    assert.equal(gradRefsA.status, 200);
    assert.ok(
      gradRefsA.json.referrals.some(
        (r: any) => r.recommended_position === 'Isolated Workspace Solar Analyst'
      ),
      'Switching demo role must preserve changes within the same visitor workspace'
    );

    // 12d. Visitor B launches a fresh Graduate demo -> MUST NOT see Visitor A's referral!
    const visitorBGrad = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(visitorBGrad.status, 200);
    const visitorBToken = visitorBGrad.json.token as string;
    assert.equal(getDemoWorkspaceCount(), 2);

    const gradRefsB = await apiRequest('/api/referrals', { token: visitorBToken });
    assert.equal(gradRefsB.status, 200);
    assert.ok(
      !gradRefsB.json.referrals.some(
        (r: any) => r.recommended_position === 'Isolated Workspace Solar Analyst'
      ),
      'Visitor B demo workspace must be completely isolated from Visitor A'
    );

    // 12e. Reset Demo Data resets ONLY Visitor A's workspace; non-demo real user is blocked (403)
    const realResetBlocked = await apiRequest('/api/auth/demo/reset', {
      method: 'POST',
      token: realToken,
    });
    assert.equal(realResetBlocked.status, 403);

    const resetA = await apiRequest('/api/auth/demo/reset', {
      method: 'POST',
      token: visitorAGradToken,
    });
    assert.equal(resetA.status, 200);
    assert.equal(resetA.json.ok, true);

    const gradRefsAfterReset = await apiRequest('/api/referrals', { token: visitorAGradToken });
    assert.equal(gradRefsAfterReset.status, 200);
    assert.ok(
      !gradRefsAfterReset.json.referrals.some(
        (r: any) => r.recommended_position === 'Isolated Workspace Solar Analyst'
      ),
      'Resetting Demo Data must restore initial fictional seed records'
    );

    // 12f. Real user login while sending a demo cookie STILL authenticates against Supabase!
    const demoCookie = (visitorAGrad.headers.get('set-cookie') || '').split(';')[0];
    const realLoginWhileDemoCookie = await apiRequest('/api/auth/login', {
      method: 'POST',
      cookie: demoCookie,
      body: { email: 'real.supabase.grad@example.my', password: 'RealPassword2026!' },
    });
    assert.equal(realLoginWhileDemoCookie.status, 200);
    assert.equal(realLoginWhileDemoCookie.json.user.is_demo, false);

    // 12g. Exit Demo deletes Visitor A's workspace immediately and invalidates Visitor A's token
    const exitA = await apiRequest('/api/auth/logout', {
      method: 'POST',
      token: visitorAGradToken,
    });
    assert.equal(exitA.status, 200);
    assert.equal(getDemoWorkspaceCount(), 1);

    const staleDemoCheck = await apiRequest('/api/graduates', { token: visitorAGradToken });
    assert.equal(staleDemoCheck.status, 401);

    // Visitor B's workspace remains active and unaffected
    const visitorBStillOk = await apiRequest('/api/graduates', { token: visitorBToken });
    assert.equal(visitorBStillOk.status, 200);
    assert.equal(visitorBStillOk.json.graduates.length, 1);

    // Live Supabase still contains ONLY the single real graduate record
    assert.equal(mock.state.tables.users.length, 1);
    assert.equal(mock.state.tables.graduate_profiles.length, 1);
    assert.equal(mock.state.tables.referrals.length, 0);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('13. Integer bounds validation, strict 2-hour absolute demo workspace expiry, and superseded workspace cleanup', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  try {
    // 13a. Reject fractional/out-of-range graduation_year and expected_salary_rm on registration (400)
    const badGradYear = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Float Year Test',
        email: 'float.year.test@example.my',
        password: 'ValidPassword123!',
        account_consent: true,
        graduation_year: 2026.5,
      },
    });
    assert.equal(badGradYear.status, 400);

    const overflowSalary = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Overflow Salary Test',
        email: 'overflow.salary.test@example.my',
        password: 'ValidPassword123!',
        account_consent: true,
        graduation_year: 2026,
        expected_salary_rm: 9999999999,
      },
    });
    assert.equal(overflowSalary.status, 400);

    // 13b. Reject fractional salary/year on graduate profile update & fractional headcount on demand
    const demoGrad = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demoGrad.status, 200);
    const demoGradToken = demoGrad.json.token as string;
    const demoGradId = demoGrad.json.profile.id as string;

    const badPatchSalary = await apiRequest(`/api/graduates/${demoGradId}`, {
      method: 'PATCH',
      token: demoGradToken,
      body: { expected_salary_rm: 3250.75 },
    });
    assert.equal(badPatchSalary.status, 400);

    const badPatchYear = await apiRequest(`/api/graduates/${demoGradId}`, {
      method: 'PATCH',
      token: demoGradToken,
      body: { graduation_year: 1900 },
    });
    assert.equal(badPatchYear.status, 400);

    // Switch to demo employer and reject fractional headcount
    const demoEmp = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: demoGradToken,
      body: { role: 'employer' },
    });
    assert.equal(demoEmp.status, 200);
    const badDemandHeadcount = await apiRequest('/api/demands', {
      method: 'POST',
      token: demoEmp.json.token,
      body: {
        job_title: 'Test Role',
        headcount: 2.5,
        required_qualification: 'Bachelor Degree',
        expected_intake_date: 'Q4 2026',
      },
    });
    assert.equal(badDemandHeadcount.status, 400);

    // 13c. Launching a fresh demo session while holding an old demo token immediately deletes old workspace
    assert.equal(getDemoWorkspaceCount(), 1);
    const freshDemo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: demoEmp.json.token,
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(freshDemo.status, 200);
    assert.equal(getDemoWorkspaceCount(), 1);
    const oldTokenRejected = await apiRequest('/api/graduates', { token: demoEmp.json.token });
    assert.equal(oldTokenRejected.status, 401);

    // 13d. Strict absolute 2-hour max demo workspace lifetime even if actively accessed mid-session
    clearAllDemoWorkspaces();
    const t0 = 1_700_000_000_000;
    const wsId = createDemoWorkspace(t0);
    // Accessed at 1h 50m -> still alive
    assert.equal(hasDemoWorkspace(wsId, t0 + 110 * 60 * 1000), true);
    // At 2h 01m from creation (only 11 minutes since last access!) -> MUST be expired
    assert.equal(hasDemoWorkspace(wsId, t0 + DEMO_WORKSPACE_TTL_MS + 60 * 1000), false);
    assert.equal(getDemoWorkspaceCount(), 0);

    // Also verify pruneExpiredDemoWorkspaces cleans up aged workspaces
    const ws2 = createDemoWorkspace(t0);
    assert.equal(hasDemoWorkspace(ws2, t0 + 60 * 60 * 1000), true);
    assert.equal(pruneExpiredDemoWorkspaces(t0 + DEMO_WORKSPACE_TTL_MS + 1), 1);
    assert.equal(getDemoWorkspaceCount(), 0);
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('14. FIX-09: Personal graduate profile editing restricted strictly to own graduate account on both PUT and PATCH, blocking CEDeC/employer/other graduates and mass assignment', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  try {
    const gradLogin = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(gradLogin.status, 200);
    const gradToken = gradLogin.json.token as string;
    const ownProfile = gradLogin.json.profile;

    // Same workspace tokens for CEDeC officer and Employer
    const adminLogin = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: gradToken,
      body: { role: 'cedec_admin', fresh: false },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    const empLogin = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: gradToken,
      body: { role: 'employer', fresh: false },
    });
    assert.equal(empLogin.status, 200);
    const empToken = empLogin.json.token as string;

    // 1. Own graduate can update via PATCH and PUT (including experience_years, career_summary, graduation_year 2015)
    const ownPatch = await apiRequest(`/api/graduates/${ownProfile.id}`, {
      method: 'PATCH',
      token: gradToken,
      body: {
        experience_years: '1–2 years',
        career_summary: 'Updated concise career summary for FIX-04.',
        graduation_year: 2015,
        availability: '1 Month Notice',
      },
    });
    assert.equal(ownPatch.status, 200);
    assert.equal(ownPatch.json.profile.experience_years, '1–2 years');
    assert.equal(ownPatch.json.profile.career_summary, 'Updated concise career summary for FIX-04.');
    assert.equal(ownPatch.json.profile.graduation_year, 2015);
    assert.equal(ownPatch.json.profile.availability, '1 Month Notice');

    // Step 5C.1 hardening: attempting to tamper with server-controlled fields on PUT is REJECTED (400) with zero mutation
    const tamperedPut = await apiRequest(`/api/graduates/${ownProfile.id}`, {
      method: 'PUT',
      token: gradToken,
      body: {
        ...ownPatch.json.profile,
        id: 'grad-hijacked',
        user_id: 'user-hijacked',
        email: 'hijacked@evil.test',
        completion_score: 999,
        updated_at: '1999-01-01T00:00:00.000Z',
        career_summary: 'Should NOT persist on rejected tampered PUT.',
      },
    });
    assert.equal(tamperedPut.status, 400);

    // Valid PUT with unchanged metadata succeeds cleanly
    const ownPut = await apiRequest(`/api/graduates/${ownProfile.id}`, {
      method: 'PUT',
      token: gradToken,
      body: {
        ...ownPatch.json.profile,
        career_summary: 'Updated via PUT with mass-assignment attempt.',
      },
    });
    assert.equal(ownPut.status, 200);
    assert.equal(ownPut.json.profile.id, ownProfile.id);
    assert.equal(ownPut.json.profile.user_id, ownProfile.user_id);
    assert.equal(ownPut.json.profile.email, ownProfile.email);
    assert.ok(ownPut.json.profile.completion_score <= 100);
    assert.notEqual(ownPut.json.profile.updated_at, '1999-01-01T00:00:00.000Z');

    // 2. Graduate CANNOT edit another graduate's profile via PUT or PATCH -> 403
    assert.equal(
      (
        await apiRequest('/api/graduates/grad-daniel', {
          method: 'PATCH',
          token: gradToken,
          body: { full_name: 'Tampered' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest('/api/graduates/grad-daniel', {
          method: 'PUT',
          token: gradToken,
          body: { full_name: 'Tampered' },
        })
      ).status,
      403
    );

    // 3. CEDeC Officer CANNOT edit any graduate profile via PUT or PATCH -> 403
    const cedecPatch = await apiRequest(`/api/graduates/${ownProfile.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { career_summary: 'CEDeC attempted overwrite' },
    });
    assert.equal(cedecPatch.status, 403);

    const cedecPut = await apiRequest(`/api/graduates/${ownProfile.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { career_summary: 'CEDeC attempted PUT overwrite' },
    });
    assert.equal(cedecPut.status, 403);

    // Confirm CEDeC read-only access, analytics, referrals, and CSV export remain intact
    const cedecGrads = await apiRequest('/api/graduates', { token: adminToken });
    assert.equal(cedecGrads.status, 200);
    assert.ok(cedecGrads.json.graduates.length >= 2);
    const refreshedOwn = cedecGrads.json.graduates.find((g: any) => g.id === ownProfile.id);
    assert.equal(refreshedOwn.career_summary, 'Updated via PUT with mass-assignment attempt.');

    assert.equal((await apiRequest('/api/analytics', { token: adminToken })).status, 200);
    assert.equal((await apiRequest('/api/export/csv', { token: adminToken })).status, 200);
    const cedecRef = await apiRequest('/api/referrals', {
      method: 'POST',
      token: adminToken,
      body: {
        graduate_id: ownProfile.id,
        company_id: 'comp-kibing',
        recommended_position: 'Solar Process Analyst',
      },
    });
    assert.equal(cedecRef.status, 201);

    // 4. Employer CANNOT edit any graduate profile via PUT or PATCH -> 403
    assert.equal(
      (
        await apiRequest(`/api/graduates/${ownProfile.id}`, {
          method: 'PATCH',
          token: empToken,
          body: { career_summary: 'Employer overwrite' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${ownProfile.id}`, {
          method: 'PUT',
          token: empToken,
          body: { career_summary: 'Employer PUT overwrite' },
        })
      ).status,
      403
    );

    // 5. Unauthenticated PUT and PATCH -> 401
    assert.equal(
      (
        await apiRequest(`/api/graduates/${ownProfile.id}`, {
          method: 'PATCH',
          body: { career_summary: 'Anon overwrite' },
        })
      ).status,
      401
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${ownProfile.id}`, {
          method: 'PUT',
          body: { career_summary: 'Anon PUT overwrite' },
        })
      ).status,
      401
    );
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('15. FIX-01/03/04/07/08: Backend validates string lengths, array bounds/types, runtime enums, graduation year 1980–2035, and preserves unchanged legacy values', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  try {
    // Registration rejects overlong career_summary (>1,000), invalid arrays, invalid enums, and out-of-range year
    const longSummaryReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Summary Length Test',
        email: 'summary.len@example.my',
        password: 'ValidPassword123!',
        career_summary: 'A'.repeat(1001),
        account_consent: true,
      },
    });
    assert.equal(longSummaryReg.status, 400);

    const badArrayTypeReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Bad Array Test',
        email: 'bad.array@example.my',
        password: 'ValidPassword123!',
        technical_skills: 'Python',
        account_consent: true,
      },
    });
    assert.equal(badArrayTypeReg.status, 400);

    const badEnumReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Bad Enum Test',
        email: 'bad.enum@example.my',
        password: 'ValidPassword123!',
        availability: 'Custom Arbitrary Text',
        account_consent: true,
      },
    });
    assert.equal(badEnumReg.status, 400);

    const yearTooLowReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Year 1979 Test',
        email: 'year.1979@example.my',
        password: 'ValidPassword123!',
        graduation_year: 1979,
        account_consent: true,
      },
    });
    assert.equal(yearTooLowReg.status, 400);

    const yearTooHighReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Year 2036 Test',
        email: 'year.2036@example.my',
        password: 'ValidPassword123!',
        graduation_year: 2036,
        account_consent: true,
      },
    });
    assert.equal(yearTooHighReg.status, 400);

    // Valid historical graduate (2010) with 1,000-char career_summary succeeds and gets education completion credit
    const historicalReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Alumni Sabah 2010',
        email: 'alumni.2010@example.my',
        password: 'ValidPassword123!',
        institution: 'Universiti Malaysia Sabah (UMS)',
        qualification_level: 'Bachelor Degree',
        programme: 'Civil Engineering',
        graduation_year: 2010,
        career_summary: 'Experienced Sabah STEM alumni returning to technical leadership. '.padEnd(
          1000,
          'x'
        ),
        availability: 'Immediate',
        experience_years: 'More than 2 years',
        account_consent: true,
      },
    });
    assert.equal(historicalReg.status, 201);
    assert.equal(historicalReg.json.profile.graduation_year, 2010);
    assert.equal(historicalReg.json.profile.career_summary.length, 1000);
    assert.ok(historicalReg.json.profile.completion_score >= 35);

    const alumniToken = historicalReg.json.token as string;
    const alumniId = historicalReg.json.profile.id as string;

    // PATCH rejects >50 items, >80 char item, non-string array element, >150 full_name, >300 portfolio_url, invalid enum
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { technical_skills: Array.from({ length: 51 }, (_, i) => `Skill ${i}`) },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { technical_skills: ['S'.repeat(81)] },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { languages: [123] },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { full_name: 'N'.repeat(151) },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { portfolio_url: `https://example.com/${'p'.repeat(290)}` },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await apiRequest(`/api/graduates/${alumniId}`, {
          method: 'PATCH',
          token: alumniToken,
          body: { experience_years: 'Not A Valid Bucket' },
        })
      ).status,
      400
    );

    // Legacy seed record (grad-hafiz has availability: 'Available after June 2027') can update unrelated fields without losing legacy value
    const hafizLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'hafiz.azman@example.com', password: 'SampleGrad2026!' },
    });
    assert.equal(hafizLogin.status, 200);
    const hafizToken = hafizLogin.json.token as string;
    const hafizProfile = hafizLogin.json.profile;
    assert.equal(hafizProfile.availability, 'Available after June 2027');

    const hafizPutUnchangedLegacy = await apiRequest(`/api/graduates/${hafizProfile.id}`, {
      method: 'PUT',
      token: hafizToken,
      body: {
        ...hafizProfile,
        phone: '016-5559999',
      },
    });
    assert.equal(hafizPutUnchangedLegacy.status, 200);
    assert.equal(hafizPutUnchangedLegacy.json.profile.availability, 'Available after June 2027');
    assert.equal(hafizPutUnchangedLegacy.json.profile.phone, '016-5559999');

    // Changing legacy availability to a NEW non-standard value is rejected (400)
    const hafizBadNewAvail = await apiRequest(`/api/graduates/${hafizProfile.id}`, {
      method: 'PATCH',
      token: hafizToken,
      body: { availability: 'Maybe next year' },
    });
    assert.equal(hafizBadNewAvail.status, 400);
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

// ============================================================================
// STEP 5C.1 — BACKEND PRIVACY SAFEGUARDS & SECURE PROFILE DATA HANDLING TESTS
// ============================================================================

test('16. Step 5C.1 (Category A): Graduate ownership, protected fields, 15 inactive extended fields, unknown keys, zero mutation, and untouched extended-column preservation (mocked PostgREST)', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1_cat_a_sentinel';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const now = '2026-12-20T08:00:00.000Z';
    const grad1PasswordHash = hashPassword('GradPass2026!');
    mock.state.tables.users.push(
      {
        id: 'user-g1',
        email: 'g1@ums.edu.my',
        password_hash: grad1PasswordHash,
        full_name: 'Grad One',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-g2',
        email: 'g2@ums.edu.my',
        password_hash: hashPassword('GradPass2026!'),
        full_name: 'Grad Two',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      }
    );

    // Seed graduate_profiles row WITH pre-existing extended columns AND an unknown future column
    mock.state.tables.graduate_profiles.push(
      {
        id: 'grad-g1',
        user_id: 'user-g1',
        full_name: 'Grad One',
        email: 'g1@ums.edu.my',
        phone: '013-1112222',
        institution: 'Universiti Malaysia Sabah (UMS)',
        faculty: 'Faculty of Computing & Informatics',
        qualification_level: 'Bachelor Degree',
        programme: 'Software Engineering',
        graduation_year: 2026,
        transcript_status: 'Temporary / Provisional Transcript',
        technical_skills: ['TypeScript'],
        practical_skills: ['Testing'],
        soft_skills: ['Communication'],
        fyp_title: 'Smart Energy Monitor',
        fyp_summary: 'Built dashboard',
        fyp_not_applicable: false,
        internship_org: 'Sabah Labs',
        internship_role: 'Intern',
        internship_summary: 'API work',
        internship_not_applicable: false,
        certifications: ['AWS CP'],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Software Engineering',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediate',
        experience_years: 'Less than 1 year (Internship)',
        expected_salary_rm: 3200,
        languages: ['English', 'Bahasa Melayu'],
        portfolio_url: 'https://github.com/grad-one',
        career_summary: 'Initial career summary.',
        account_consent: true,
        employer_preview_consent: false,
        completion_score: 100,
        updated_at: now,
        // Pre-existing Step 5B.2 extended column values in PostgreSQL
        academic_stage: 'final_year_student',
        opportunity_preference: 'full_time',
        cgpa: 3.92,
        cgpa_scale: 4.0,
        headline: 'Pre-existing extended headline',
        work_experiences: [{ id: 'w1', organisation: 'Sabah Tech', position: 'Intern' }],
        // Unknown future DB column sentinel
        future_unknown_db_col: 'SENTINEL_FUTURE_DB_COL',
      },
      {
        id: 'grad-g2',
        user_id: 'user-g2',
        full_name: 'Grad Two',
        email: 'g2@ums.edu.my',
        phone: '014-3334444',
        institution: 'UMS',
        faculty: 'Engineering',
        qualification_level: 'Bachelor Degree',
        programme: 'Civil Engineering',
        graduation_year: 2026,
        transcript_status: 'Completed Official Transcript',
        technical_skills: ['AutoCAD'],
        practical_skills: [],
        soft_skills: [],
        fyp_title: 'Bridge Sensor',
        fyp_summary: '',
        fyp_not_applicable: false,
        internship_org: '',
        internship_role: '',
        internship_summary: '',
        internship_not_applicable: true,
        certifications: [],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Civil',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediate',
        experience_years: 'No prior experience',
        expected_salary_rm: 3000,
        languages: ['English'],
        portfolio_url: '',
        career_summary: 'Grad two summary.',
        account_consent: true,
        employer_preview_consent: false,
        completion_score: 85,
        updated_at: now,
      }
    );

    mock.state.tables.graduate_private_profiles.push({
      graduate_id: 'grad-g1',
      user_id: 'user-g1',
      professional_references: [{ id: 'ref-1', name: 'Dr. Secret Ref', email: 'secretref@ums.edu.my' }],
      profile_photo_path: 'graduates/grad-g1/private-avatar.webp',
      resume_preferences: { template: 'classic' },
      updated_at: now,
    });

    const loginRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'g1@ums.edu.my', password: 'GradPass2026!' },
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.json.token as string;

    // Login response must never leak password_hash, private fields, or unknown future DB columns
    const loginText = JSON.stringify(loginRes.json);
    assert.equal(loginText.includes('password_hash'), false);
    assert.equal(loginText.includes(grad1PasswordHash), false);
    assert.equal(loginText.includes('SENTINEL_FUTURE_DB_COL'), false);
    assert.equal(loginText.includes('private-avatar.webp'), false);
    assert.equal(loginText.includes('Dr. Secret Ref'), false);

    // Owner can read own profile via GET /api/graduates and GET /api/graduates/:id
    const ownList = await apiRequest('/api/graduates', { token });
    assert.equal(ownList.status, 200);
    assert.equal(ownList.json.graduates.length, 1);
    assert.equal('future_unknown_db_col' in ownList.json.graduates[0], false);
    assert.equal('cgpa' in ownList.json.graduates[0], false);

    const ownDetail = await apiRequest('/api/graduates/grad-g1', { token });
    assert.equal(ownDetail.status, 200);
    assert.equal(ownDetail.json.profile.id, 'grad-g1');
    assert.equal('future_unknown_db_col' in ownDetail.json.profile, false);

    // Graduate CANNOT read or edit another graduate's profile -> 403
    assert.equal((await apiRequest('/api/graduates/grad-g2', { token })).status, 403);
    assert.equal(
      (await apiRequest('/api/graduates/grad-g2', { method: 'PATCH', token, body: { phone: '011-0000000' } }))
        .status,
      403
    );

    const snapshotBeforeRejections = JSON.stringify(mock.state.tables.graduate_profiles[0]);

    // Reject protected fields on PATCH (zero DB mutation)
    const protectedMutations: Array<Record<string, unknown>> = [
      { id: 'grad-hacked' },
      { user_id: 'user-g2' },
      { email: 'hacked@evil.test' },
      { role: 'cedec_admin' },
      { company_id: 'comp-kibing' },
      { password_hash: 'fakehash' },
      { completion_score: 100 },
      { updated_at: '1999-01-01T00:00:00.000Z' },
      { employment_status_updated_at: '1999-01-01T00:00:00.000Z' },
      { pdpa_consent_at: '1999-01-01T00:00:00.000Z' },
      { profile_photo_path: 'graduates/grad-g2/other.webp' },
      { professional_references: [] },
      { resume_preferences: { template: 'modern' } },
      { unknown_mass_assign_key: 'bad' },
    ];
    for (const payload of protectedMutations) {
      const res = await apiRequest('/api/graduates/grad-g1', {
        method: 'PATCH',
        token,
        body: { phone: '019-9999999', ...payload },
      });
      assert.equal(res.status, 400, `Expected 400 for protected/unknown PATCH payload ${JSON.stringify(payload)}`);
    }

    // Reject ALL 15 inactive extended profile fields on PATCH and on POST /api/auth/register
    for (const extendedKey of INACTIVE_EXTENDED_PROFILE_FIELDS) {
      const patchRes = await apiRequest('/api/graduates/grad-g1', {
        method: 'PATCH',
        token,
        body: { [extendedKey]: 'blocked-in-5c1' },
      });
      assert.equal(patchRes.status, 400, `Expected 400 for inactive extended PATCH field "${extendedKey}"`);
    }

    // Confirm ZERO database mutation occurred from all rejected PATCH attempts
    assert.equal(JSON.stringify(mock.state.tables.graduate_profiles[0]), snapshotBeforeRejections);

    // Registration rejects inactive extended fields and unknown keys with 400 and zero DB insert
    const userCountBefore = mock.state.tables.users.length;
    for (const badRegField of ['cgpa', 'academic_stage', 'profile_photo_path', 'unknown_reg_key']) {
      const regBad = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: 'New Grad',
          email: `bad-${badRegField}@ums.edu.my`,
          password: 'ValidPassword2026!',
          account_consent: true,
          [badRegField]: 'bad',
        },
      });
      assert.equal(regBad.status, 400, `Expected 400 for disallowed registration field "${badRegField}"`);
    }
    assert.equal(mock.state.tables.users.length, userCountBefore);

    // Legitimate legacy PATCH updates allowed fields while PRESERVING untouched pre-existing extended columns in DB
    const validPatch = await apiRequest('/api/graduates/grad-g1', {
      method: 'PATCH',
      token,
      body: {
        phone: '013-7778888',
        career_summary: 'Legitimate Step 5C.1 update.',
        employer_preview_consent: true,
      },
    });
    assert.equal(validPatch.status, 200);
    assert.equal(validPatch.json.profile.phone, '013-7778888');
    assert.equal(validPatch.json.profile.employer_preview_consent, true);

    const dbRowAfterPatch = mock.state.tables.graduate_profiles[0];
    assert.equal(dbRowAfterPatch.cgpa, 3.92, 'Pre-existing extended cgpa must be preserved');
    assert.equal(dbRowAfterPatch.academic_stage, 'final_year_student', 'Pre-existing academic_stage must be preserved');
    assert.equal(dbRowAfterPatch.headline, 'Pre-existing extended headline', 'Pre-existing headline must be preserved');
    assert.deepEqual(dbRowAfterPatch.work_experiences, [
      { id: 'w1', organisation: 'Sabah Tech', position: 'Intern' },
    ]);

    // Confirm owner-scoped PATCH filter (`user_id=eq.user-g1`) was sent to PostgREST
    const gradPatchLog = mock.state.requestLog.find(
      (r) => r.method === 'PATCH' && r.path === 'graduate_profiles'
    );
    assert.ok(gradPatchLog);
    assert.equal(gradPatchLog.search.includes('id=eq.grad-g1'), true);
    assert.equal(gradPatchLog.search.includes('user_id=eq.user-g1'), true);

    // New registration succeeds cleanly and does NOT auto-create a graduate_private_profiles row
    const privateCountBefore = mock.state.tables.graduate_private_profiles.length;
    const validReg = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Clean New Graduate',
        email: 'clean.new@ums.edu.my',
        password: 'CleanPassword2026!',
        account_consent: true,
        institution: 'UMS',
        qualification_level: 'Bachelor Degree',
        programme: 'Computer Science',
        graduation_year: 2026,
      },
    });
    assert.equal(validReg.status, 201);
    assert.equal(mock.state.tables.graduate_private_profiles.length, privateCountBefore);
    assert.equal('password_hash' in validReg.json.user, false);

    // Zero select=* queries across all PostgREST calls
    const starQueries = mock.state.requestLog.filter((r) => r.search.includes('select=*'));
    assert.equal(starQueries.length, 0, `Unexpected select=* queries: ${JSON.stringify(starQueries)}`);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    resetAllRateLimits();
    await mock.close();
  }
});

test('17. Step 5C.1 (Category B): Employer privacy, direct-ID bypass prevention, authoritative DB company_id, consent withdrawal, and sentinel non-leakage (mocked PostgREST)', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1_cat_b_sentinel';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const now = '2026-12-20T09:00:00.000Z';
    const pwHash = hashPassword('EmpPass2026!');

    mock.state.tables.companies.push(
      {
        id: 'comp-a',
        name: 'Verified Partner A',
        industry_sector: 'Energy',
        location: 'KKIP',
        contact_person: 'HR A',
        contact_email: 'hra@compa.my',
        contact_phone: '088-111111',
        verification_status: 'verified',
        loi_reference: 'UMS-CEDeC-LOI-2026-101',
        background_checked: true,
        safety_scope_notes: 'Verified.',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-b',
        name: 'Verified Partner B',
        industry_sector: 'Tech',
        location: 'Kota Kinabalu',
        contact_person: 'HR B',
        contact_email: 'hrb@compb.my',
        contact_phone: '088-222222',
        verification_status: 'verified',
        loi_reference: 'UMS-CEDeC-LOI-2026-102',
        background_checked: true,
        safety_scope_notes: 'Verified.',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-pending',
        name: 'Pending Partner C',
        industry_sector: 'Tech',
        location: 'Sandakan',
        contact_person: 'HR C',
        contact_email: 'hrc@compc.my',
        contact_phone: '088-333333',
        verification_status: 'pending',
        loi_reference: '',
        background_checked: false,
        safety_scope_notes: '',
        reviewed_by: '',
        reviewed_at: null,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-placeholder-loi',
        name: 'Placeholder LOI Corp',
        industry_sector: 'Tech',
        location: 'Tawau',
        contact_person: 'HR D',
        contact_email: 'hrd@compd.my',
        contact_phone: '088-444444',
        verification_status: 'verified',
        loi_reference: 'TBD',
        background_checked: true,
        safety_scope_notes: 'Incomplete LOI.',
        reviewed_by: 'Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      }
    );

    mock.state.tables.users.push(
      { id: 'user-emp-a', email: 'emp.a@compa.my', password_hash: pwHash, full_name: 'Emp A', role: 'employer', company_id: 'comp-a', pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-emp-b', email: 'emp.b@compb.my', password_hash: pwHash, full_name: 'Emp B', role: 'employer', company_id: 'comp-b', pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-emp-pending', email: 'emp.c@compc.my', password_hash: pwHash, full_name: 'Emp C', role: 'employer', company_id: 'comp-pending', pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-emp-placeholder', email: 'emp.d@compd.my', password_hash: pwHash, full_name: 'Emp D', role: 'employer', company_id: 'comp-placeholder-loi', pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-grad-preview', email: 'preview@ums.edu.my', password_hash: pwHash, full_name: 'Preview Grad', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-grad-private', email: 'private@ums.edu.my', password_hash: pwHash, full_name: 'Private Grad', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false },
      { id: 'user-grad-referred', email: 'referred@ums.edu.my', password_hash: pwHash, full_name: 'Referred Grad', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now, is_demo: false }
    );

    mock.state.tables.graduate_profiles.push(
      {
        id: 'grad-preview',
        user_id: 'user-grad-preview',
        full_name: 'Preview Grad',
        email: 'preview.real@ums.edu.my',
        phone: '013-5551234',
        institution: 'UMS',
        faculty: 'Computing',
        qualification_level: 'Bachelor Degree',
        programme: 'Data Science',
        graduation_year: 2026,
        transcript_status: 'Temporary / Provisional Transcript',
        technical_skills: ['Python', 'SQL'],
        practical_skills: ['Lab QA'],
        soft_skills: ['Teamwork'],
        fyp_title: 'Solar Forecast — reach preview.real@ums.edu.my or +6013-5551234 at https://leak.example.com',
        fyp_summary: 'SENTINEL_FYP_SUMMARY_SECRET',
        fyp_not_applicable: false,
        internship_org: 'SENTINEL_INTERNSHIP_ORG',
        internship_role: 'Intern',
        internship_summary: 'SENTINEL_INTERNSHIP_SUMMARY',
        internship_not_applicable: false,
        certifications: ['AWS'],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Analytics (www.personal-cv.my)',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediate',
        experience_years: 'Less than 1 year (Internship)',
        expected_salary_rm: 3100,
        languages: ['English'],
        portfolio_url: 'https://github.com/preview-real',
        career_summary: 'SENTINEL_CAREER_SUMMARY',
        account_consent: true,
        employer_preview_consent: true,
        completion_score: 100,
        updated_at: now,
        cgpa: 3.88,
        linkedin_url: 'https://linkedin.com/in/sentinel-preview',
        professional_references: [{ id: 'r1', name: 'SENTINEL_REF' }],
        profile_photo_path: 'graduates/grad-preview/photo.webp',
        future_sentinel_col: 'SENTINEL_FUTURE_PREVIEW',
      },
      {
        id: 'grad-private',
        user_id: 'user-grad-private',
        full_name: 'Private Grad',
        email: 'private.real@ums.edu.my',
        phone: '014-6667777',
        institution: 'UMS',
        faculty: 'Engineering',
        qualification_level: 'Bachelor Degree',
        programme: 'Mechanical Engineering',
        graduation_year: 2026,
        transcript_status: 'Completed Official Transcript',
        technical_skills: ['CAD'],
        practical_skills: [],
        soft_skills: [],
        fyp_title: 'Turbine',
        fyp_summary: '',
        fyp_not_applicable: false,
        internship_org: '',
        internship_role: '',
        internship_summary: '',
        internship_not_applicable: true,
        certifications: [],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Mechanical',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediate',
        experience_years: 'No prior experience',
        expected_salary_rm: 3000,
        languages: ['English'],
        portfolio_url: '',
        career_summary: 'Private graduate summary.',
        account_consent: true,
        employer_preview_consent: false,
        completion_score: 80,
        updated_at: now,
      },
      {
        id: 'grad-referred',
        user_id: 'user-grad-referred',
        full_name: 'Referred Grad',
        email: 'referred.real@ums.edu.my',
        phone: '016-7778888',
        institution: 'UMS',
        faculty: 'Engineering',
        qualification_level: 'Bachelor Degree',
        programme: 'Electrical Engineering',
        graduation_year: 2026,
        transcript_status: 'Completed Official Transcript',
        technical_skills: ['PLC', 'SCADA'],
        practical_skills: ['Diagnostics'],
        soft_skills: ['Leadership'],
        fyp_title: 'Inverter Control',
        fyp_summary: 'High-efficiency inverter.',
        fyp_not_applicable: false,
        internship_org: 'Sabah Power',
        internship_role: 'Trainee',
        internship_summary: 'Grid maintenance.',
        internship_not_applicable: false,
        certifications: ['Competent Wireman'],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Electrical',
        preferred_location: 'KKIP',
        availability: 'Immediate',
        experience_years: 'Less than 1 year (Internship)',
        expected_salary_rm: 3500,
        languages: ['English', 'Bahasa Melayu'],
        portfolio_url: 'https://github.com/referred-grad',
        career_summary: 'Electrical engineer.',
        account_consent: true,
        employer_preview_consent: false,
        completion_score: 100,
        updated_at: now,
        professional_references: [{ id: 'r2', name: 'SENTINEL_REFERRED_REF' }],
        profile_photo_path: 'graduates/grad-referred/photo.webp',
        future_unknown_col: 'SENTINEL_REFERRED_UNKNOWN',
      }
    );

    mock.state.tables.referrals.push({
      id: 'ref-comp-a',
      graduate_id: 'grad-referred',
      company_id: 'comp-a',
      recommended_position: 'Electrical Engineer',
      status: 'Referred',
      cedec_notes: 'Strong match.',
      employer_notes: '',
      referred_by: 'CEDeC Officer',
      referred_at: now,
      updated_at: now,
    });

    const empALogin = await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'emp.a@compa.my', password: 'EmpPass2026!' } });
    const empBLogin = await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'emp.b@compb.my', password: 'EmpPass2026!' } });
    const empCLogin = await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'emp.c@compc.my', password: 'EmpPass2026!' } });
    const empDLogin = await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'emp.d@compd.my', password: 'EmpPass2026!' } });
    const referredGradLogin = await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'referred@ums.edu.my', password: 'EmpPass2026!' } });

    const empAToken = empALogin.json.token as string;
    const empBToken = empBLogin.json.token as string;
    const empCToken = empCLogin.json.token as string;
    const empDToken = empDLogin.json.token as string;
    const referredGradToken = referredGradLogin.json.token as string;

    // 1. Masked preview list excludes non-consenting graduates and scrubs/omits all sentinel fields
    const empAGrads = await apiRequest('/api/graduates', { token: empAToken });
    assert.equal(empAGrads.status, 200);
    assert.equal(empAGrads.json.graduates.length, 1);
    const preview = empAGrads.json.graduates[0];
    assert.match(preview.id, /^preview-[0-9a-f]{16}$/);
    assert.match(preview.full_name, /^Candidate #[0-9A-F]{6}$/);
    assert.equal(preview.is_masked_preview, true);
    assert.equal(preview.email, '');
    assert.equal(preview.phone, '');
    assert.equal(preview.portfolio_url, '');
    const previewJson = JSON.stringify(preview);
    for (const leaked of [
      'preview.real@ums.edu.my',
      '5551234',
      'https://leak.example.com',
      'www.personal-cv.my',
      'SENTINEL_',
      '3.88',
      'linkedin.com/in/sentinel',
      'photo.webp',
      'user-grad-preview',
    ]) {
      assert.equal(previewJson.includes(leaked), false, `Masked preview leaked "${leaked}"`);
    }

    // 2. Direct graduate-ID bypass prevention: Employer A CANNOT view non-consenting unreferred grad-private -> 403
    assert.equal((await apiRequest('/api/graduates/grad-private', { token: empAToken })).status, 403);

    // 3. Authorised referred graduate access for Company A works (GET /api/graduates/:id + GET /api/referrals)
    //    while STILL excluding private fields, user_id, and unknown DB columns
    const refDetailA = await apiRequest('/api/graduates/grad-referred', { token: empAToken });
    assert.equal(refDetailA.status, 200);
    assert.equal(refDetailA.json.profile.is_masked_preview, false);
    assert.equal(refDetailA.json.profile.email, 'referred.real@ums.edu.my');
    assert.equal(refDetailA.json.profile.phone, '016-7778888');
    assert.equal('user_id' in refDetailA.json.profile, false);
    assert.equal('professional_references' in refDetailA.json.profile, false);
    assert.equal('profile_photo_path' in refDetailA.json.profile, false);
    assert.equal('future_unknown_col' in refDetailA.json.profile, false);

    const refsA = await apiRequest('/api/referrals', { token: empAToken });
    assert.equal(refsA.status, 200);
    assert.equal(refsA.json.referrals.length, 1);
    assert.equal(refsA.json.referrals[0].graduate_email, 'referred.real@ums.edu.my');
    assert.equal(refsA.json.referrals[0].graduate_phone, '016-7778888');

    // 4. Cross-company isolation: Company B CANNOT view Company A's referred graduate or referral
    assert.equal((await apiRequest('/api/graduates/grad-referred', { token: empBToken })).status, 403);
    const refsB = await apiRequest('/api/referrals', { token: empBToken });
    assert.equal(refsB.status, 200);
    assert.equal(refsB.json.referrals.length, 0);

    // 5. Pending and placeholder-LOI companies are blocked from previews and direct detail
    assert.deepEqual((await apiRequest('/api/graduates', { token: empCToken })).json.graduates, []);
    assert.equal((await apiRequest('/api/graduates/grad-preview', { token: empCToken })).status, 403);
    assert.deepEqual((await apiRequest('/api/graduates', { token: empDToken })).json.graduates, []);
    assert.equal((await apiRequest('/api/graduates/grad-preview', { token: empDToken })).status, 403);

    // 6. Consent withdrawal: referred graduate withdraws account_consent -> Employer A IMMEDIATELY loses contact & detail access
    const withdrawRes = await apiRequest('/api/graduates/grad-referred', {
      method: 'PATCH',
      token: referredGradToken,
      body: { account_consent: false },
    });
    assert.equal(withdrawRes.status, 200);
    assert.equal((await apiRequest('/api/graduates/grad-referred', { token: empAToken })).status, 403);
    const refsAfterWithdraw = await apiRequest('/api/referrals', { token: empAToken });
    assert.equal(refsAfterWithdraw.status, 200);
    assert.equal(refsAfterWithdraw.json.referrals[0].graduate_email, undefined);
    assert.equal(refsAfterWithdraw.json.referrals[0].graduate_phone, undefined);

    // 7. Authoritative DB company_id check: even with a valid JWT whose claim says company_id='comp-a',
    //    reassigning the DB user record to 'comp-pending' immediately blocks Company A access!
    const empAUserRow = mock.state.tables.users.find((u) => u.id === 'user-emp-a');
    empAUserRow.company_id = 'comp-pending';
    assert.deepEqual((await apiRequest('/api/graduates', { token: empAToken })).json.graduates, []);
    assert.equal((await apiRequest('/api/graduates/grad-preview', { token: empAToken })).status, 403);
    assert.equal(
      (
        await apiRequest('/api/referrals/ref-comp-a', {
          method: 'PATCH',
          token: empAToken,
          body: { status: 'Shortlisted' },
        })
      ).status,
      403
    );
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    resetAllRateLimits();
    await mock.close();
  }
});

test('18. Step 5C.1 (Categories C, D, E, F): CEDeC compatibility, private-profile ownership helpers, inactive private routes, CSV injection & allowlist, analytics DTOs, secret non-leakage, and demo isolation', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1_cat_cdef_do_not_leak';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const now = '2026-12-20T10:00:00.000Z';
    const pwHash = hashPassword('AdminPass2026!');

    mock.state.tables.users.push({
      id: 'user-cedec-1',
      email: 'cedec@ums.edu.my',
      password_hash: pwHash,
      full_name: 'CEDeC Officer',
      role: 'cedec_admin',
      company_id: null,
      pdpa_consent: true,
      pdpa_consent_at: now,
      created_at: now,
      is_demo: false,
    });

    mock.state.tables.graduate_profiles.push({
      id: 'grad-csv-1',
      user_id: 'user-csv-1',
      full_name: '  =HYPERLINK("http://evil.test","Click")',
      email: 'csvgrad@ums.edu.my',
      phone: '013-9001122',
      institution: 'UMS',
      faculty: '\t+SUM(A1:A2)',
      qualification_level: 'Bachelor Degree',
      programme: '-CMD|bad, "Honours"',
      graduation_year: 2026,
      transcript_status: 'Completed Official Transcript',
      technical_skills: ['@EVIL()'],
      practical_skills: [],
      soft_skills: [],
      fyp_title: 'Clean Energy',
      fyp_summary: '',
      fyp_not_applicable: false,
      internship_org: '',
      internship_role: '',
      internship_summary: '',
      internship_not_applicable: true,
      certifications: [],
      employment_status: 'Looking for STEM/TVET Job',
      employment_status_updated_at: now,
      preferred_field: 'Energy',
      preferred_location: 'Kota Kinabalu',
      availability: 'Immediate',
      experience_years: 'Less than 1 year (Internship)',
      expected_salary_rm: 3000,
      languages: ['English'],
      portfolio_url: '',
      career_summary: 'Summary',
      account_consent: true,
      employer_preview_consent: false,
      completion_score: 90,
      updated_at: now,
      // Extended + private + unknown sentinels that MUST NOT enter CEDeC responses or CSV
      cgpa: 3.99,
      academic_stage: 'graduated',
      professional_references: [{ id: 'ref-priv', name: 'SENTINEL_CSV_REF' }],
      profile_photo_path: 'graduates/grad-csv-1/SENTINEL_PHOTO.webp',
      future_unknown_col: 'SENTINEL_CEDEC_UNKNOWN',
    });

    mock.state.tables.graduate_private_profiles.push({
      graduate_id: 'grad-csv-1',
      user_id: 'user-csv-1',
      professional_references: [
        {
          id: 'ref-1',
          name: 'Prof. Mentor',
          title: 'Professor',
          organisation: 'UMS',
          relationship: 'FYP Supervisor',
          email: 'mentor@ums.edu.my',
          phone: '088-320000',
          consent_attested: true,
          consent_attested_at: now,
          unexpected_nested: 'SENTINEL_NESTED_REF',
        },
      ],
      profile_photo_path: 'graduates/grad-csv-1/private-bucket-object.webp',
      resume_preferences: { template: 'modern', show_cgpa: true, injected_pref: 'BAD' },
      updated_at: now,
    });

    const adminLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'cedec@ums.edu.my', password: 'AdminPass2026!' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    // C1. CEDeC reads graduates & detail without leaking private/unknown columns, and cannot edit (403)
    const cedecList = await apiRequest('/api/graduates', { token: adminToken });
    assert.equal(cedecList.status, 200);
    const cedecListJson = JSON.stringify(cedecList.json);
    assert.equal(cedecListJson.includes('SENTINEL_'), false);
    assert.equal(cedecListJson.includes('sb_secret_'), false);

    const cedecDetail = await apiRequest('/api/graduates/grad-csv-1', { token: adminToken });
    assert.equal(cedecDetail.status, 200);
    assert.equal('future_unknown_col' in cedecDetail.json.profile, false);
    assert.equal('profile_photo_path' in cedecDetail.json.profile, false);

    assert.equal(
      (await apiRequest('/api/graduates/grad-csv-1', { method: 'PATCH', token: adminToken, body: { phone: '011-111' } }))
        .status,
      403
    );

    // C2 / F. CSV export neutralizes leading-whitespace/tab/formula characters, preserves DB values, and excludes sentinels
    const csvRes = await apiRequest('/api/export/csv', { token: adminToken });
    assert.equal(csvRes.status, 200);
    assert.equal(csvRes.text.includes(`"'=HYPERLINK(""http://evil.test"",""Click"")"`), true);
    assert.equal(csvRes.text.includes(`'+SUM(A1:A2)`), true);
    assert.equal(csvRes.text.includes(`"'-CMD|bad, ""Honours"""`), true);
    assert.equal(csvRes.text.includes(`'@EVIL()`), true);
    assert.equal(csvRes.text.includes('SENTINEL_'), false);
    assert.equal(csvRes.text.includes('3.99'), false);
    // Original DB record untouched
    assert.equal(
      mock.state.tables.graduate_profiles[0].full_name,
      '  =HYPERLINK("http://evil.test","Click")'
    );

    // C3 / F. Analytics returns aggregate DTO only (zero raw graduate records or contact details)
    const analyticsRes = await apiRequest('/api/analytics', { token: adminToken });
    assert.equal(analyticsRes.status, 200);
    const analyticsJson = JSON.stringify(analyticsRes.json);
    assert.equal(analyticsJson.includes('csvgrad@ums.edu.my'), false);
    assert.equal(analyticsJson.includes('013-9001122'), false);
    assert.equal(analyticsJson.includes('SENTINEL_'), false);

    // D1. Server-side private profile ownership helper + browser-safe serializer + internal DB helper
    const dbPrivateOwner = await db.findPrivateProfileByOwner('grad-csv-1', 'user-csv-1');
    assert.ok(dbPrivateOwner);
    assert.equal(await db.findPrivateProfileByOwner('grad-csv-1', 'wrong-user'), null);

    // Owner receives browser-safe DTO WITHOUT raw profile_photo_path and WITHOUT unexpected nested properties
    const ownerSafe = serializePrivateProfileForOwnerClient(dbPrivateOwner, {
      authenticatedUserId: 'user-csv-1',
      authenticatedRole: 'graduate',
      targetGraduateId: 'grad-csv-1',
      profileOwnerUserId: 'user-csv-1',
    });
    assert.ok(ownerSafe);
    assert.equal(ownerSafe.has_profile_photo, true);
    assert.equal('profile_photo_path' in (ownerSafe as unknown as Record<string, unknown>), false);
    const ownerSafeJson = JSON.stringify(ownerSafe);
    assert.equal(ownerSafeJson.includes('private-bucket-object.webp'), false);
    assert.equal(ownerSafeJson.includes('SENTINEL_NESTED_REF'), false);
    assert.equal(ownerSafeJson.includes('injected_pref'), false);

    // Non-owner, wrong graduate_id, CEDeC officer, and employer are all rejected
    for (const deniedCtx of [
      { authenticatedUserId: 'user-other', authenticatedRole: 'graduate', targetGraduateId: 'grad-csv-1', profileOwnerUserId: 'user-csv-1' },
      { authenticatedUserId: 'user-csv-1', authenticatedRole: 'graduate', targetGraduateId: 'grad-other', profileOwnerUserId: 'user-csv-1' },
      { authenticatedUserId: 'user-cedec-1', authenticatedRole: 'cedec_admin', targetGraduateId: 'grad-csv-1', profileOwnerUserId: 'user-csv-1' },
      { authenticatedUserId: 'user-emp-1', authenticatedRole: 'employer', targetGraduateId: 'grad-csv-1', profileOwnerUserId: 'user-csv-1' },
    ]) {
      assert.equal(verifyPrivateProfileOwnership(deniedCtx, dbPrivateOwner).allowed, false);
      assert.equal(serializePrivateProfileForOwnerClient(dbPrivateOwner, deniedCtx), null);
    }

    // D2. Public HTTP endpoints for graduate_private_profiles MUST remain inactive (404)
    assert.equal((await apiRequest('/api/graduates/grad-csv-1/private', { token: adminToken })).status, 404);
    assert.equal((await apiRequest('/api/private-profile', { token: adminToken })).status, 404);

    // E. Demo workspace enforces identical Step 5C.1 protections with zero live Supabase access
    const reqCountBeforeDemo = mock.state.requestLog.length;
    const demoGrad = await apiRequest('/api/auth/demo', { method: 'POST', body: { role: 'graduate', fresh: true } });
    assert.equal(demoGrad.status, 200);
    const demoGradToken = demoGrad.json.token as string;
    const demoGradId = demoGrad.json.profile.id as string;

    // Demo graduate cannot submit inactive extended fields or protected fields
    assert.equal(
      (await apiRequest(`/api/graduates/${demoGradId}`, { method: 'PATCH', token: demoGradToken, body: { cgpa: 3.9 } }))
        .status,
      400
    );
    assert.equal(
      (await apiRequest(`/api/graduates/${demoGradId}`, { method: 'PATCH', token: demoGradToken, body: { role: 'cedec_admin' } }))
        .status,
      400
    );
    // Demo graduate cannot view another demo graduate via GET /api/graduates/:id
    assert.equal((await apiRequest('/api/graduates/grad-daniel', { token: demoGradToken })).status, 403);

    // Demo employer gets masked preview & is blocked from non-consenting unreferred graduate
    const demoEmp = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: demoGradToken,
      body: { role: 'employer', fresh: false },
    });
    assert.equal(demoEmp.status, 200);
    const demoEmpToken = demoEmp.json.token as string;
    const demoEmpGrads = await apiRequest('/api/graduates', { token: demoEmpToken });
    assert.equal(demoEmpGrads.status, 200);
    assert.ok(demoEmpGrads.json.graduates.every((g: any) => g.is_masked_preview === true && !('user_id' in g)));

    // Confirm ZERO live PostgREST calls were triggered during demo session operations
    assert.equal(mock.state.requestLog.length, reqCountBeforeDemo);

    // Confirm ZERO select=* queries across the entire mocked PostgREST run
    const starQueries = mock.state.requestLog.filter((r) => r.search.includes('select=*'));
    assert.equal(starQueries.length, 0);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('19. Step 5C.1a (SEC-5C-001 & SEC-5C-002): Employer preview & restricted referral projections eliminate direct and indirect contact leakage across GET /api/graduates, GET /api/graduates/:id, GET /api/referrals, and PATCH /api/referrals/:id', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1a_sec001_002';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const now = '2026-12-23T07:00:00.000Z';
    const pwHash = hashPassword('EmployerPass2026!');

    // Verified eligible company + ineligible company (pending/revoked/missing bg/placeholder LOI tested)
    mock.state.tables.companies.push(
      {
        id: 'comp-5c1a-verified',
        name: 'Verified Partner Sdn Bhd',
        industry_sector: 'Renewable Energy',
        location: 'Kota Kinabalu',
        contact_person: 'HR Manager',
        contact_email: 'hr@verified-partner.my',
        contact_phone: '088-300100',
        verification_status: 'verified',
        loi_reference: 'LOI-UMS-2026-888',
        background_checked: true,
        safety_scope_notes: 'Verified partner.',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-5c1a-ineligible',
        name: 'Pending Partner Sdn Bhd',
        industry_sector: 'Manufacturing',
        location: 'KKIP',
        contact_person: 'HR Pending',
        contact_email: 'hr@pending-partner.my',
        contact_phone: '088-300200',
        verification_status: 'pending',
        loi_reference: 'LOI-PENDING-001',
        background_checked: false,
        safety_scope_notes: '',
        reviewed_by: '',
        reviewed_at: null,
        revocation_reason: '',
        created_at: now,
      }
    );

    mock.state.tables.users.push(
      {
        id: 'user-emp-verified',
        email: 'hr@verified-partner.my',
        password_hash: pwHash,
        full_name: 'Verified HR',
        role: 'employer',
        company_id: 'comp-5c1a-verified',
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-emp-ineligible',
        email: 'hr@pending-partner.my',
        password_hash: pwHash,
        full_name: 'Pending HR',
        role: 'employer',
        company_id: 'comp-5c1a-ineligible',
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-grad-sentinel',
        email: 'sentinel.grad@example.invalid',
        password_hash: pwHash,
        full_name: 'Sentinel Graduate',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-cedec-5c1a',
        email: 'officer5c1a@ums.edu.my',
        password_hash: pwHash,
        full_name: 'CEDeC Officer 5C1a',
        role: 'cedec_admin',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      }
    );

    // Graduate with sentinel contact strings placed inside EVERY free-text field
    mock.state.tables.graduate_profiles.push({
      id: 'grad-sentinel-1',
      user_id: 'user-grad-sentinel',
      full_name: 'Aisyah Sentinel (sentinel@example.invalid)',
      email: 'sentinel.grad@example.invalid',
      phone: '013-8824190',
      institution: 'UMS — call 088-320000',
      faculty: 'Engineering https://faculty-sentinel.example.invalid',
      qualification_level: 'Bachelor Degree',
      programme: 'Software Engineering (wa.me/60138824190)',
      graduation_year: 2026,
      transcript_status: 'Official Transcript Available',
      technical_skills: ['Node.js', 'Call +60 13-882 4190'],
      practical_skills: ['Lab Safety (088) 320-000'],
      soft_skills: ['Communication linkedin.com/in/sentinel-grad'],
      fyp_title: 'Smart Grid 2026 — sentinel@example.invalid',
      fyp_summary: 'Internal summary with sentinel@example.invalid',
      fyp_not_applicable: false,
      internship_org: 'Sentinel Corp (088-320000 / https://intern-sentinel.example.invalid)',
      internship_role: 'Intern',
      internship_summary: 'Summary',
      internship_not_applicable: false,
      certifications: ['ISO 9001', 'Verify at mycv.my/sentinel'],
      employment_status: 'Looking for STEM/TVET Job',
      employment_status_updated_at: now,
      preferred_field: 'Power Systems mailto:sentinel@example.invalid',
      preferred_location: 'Contact sentinel@example.invalid in Kota Kinabalu',
      availability: 'Call +65 9123 4567 after June',
      experience_years: '1 year github.com/sentinel-grad',
      expected_salary_rm: 3200,
      languages: ['Bahasa Melayu', 'English, sentinel@example.invalid'],
      portfolio_url: 'https://portfolio-sentinel.example.invalid',
      career_summary: 'Private summary sentinel@example.invalid',
      account_consent: true,
      employer_preview_consent: true,
      completion_score: 95,
      updated_at: now,
      academic_stage: 'fresh_graduate',
      opportunity_preference: 'full_time',
      headline: 'Engineer sentinel@example.invalid',
    });

    // Referrals carrying sentinel contact strings in cedec_notes, employer_notes, recommended_position
    mock.state.tables.referrals.push(
      {
        id: 'ref-verified-1',
        graduate_id: 'grad-sentinel-1',
        company_id: 'comp-5c1a-verified',
        recommended_position: 'Engineer (contact sentinel@example.invalid / 088-320000)',
        status: 'Referred',
        cedec_notes: 'Direct contact: sentinel@example.invalid, 013-8824190, https://cedec-sentinel.example.invalid',
        employer_notes: 'HR called +60 13-882 4190 and emailed sentinel@example.invalid',
        referred_by: 'CEDeC Officer 5C1a',
        referred_at: now,
        updated_at: now,
      },
      {
        id: 'ref-ineligible-1',
        graduate_id: 'grad-sentinel-1',
        company_id: 'comp-5c1a-ineligible',
        recommended_position: 'Technician (reach sentinel@example.invalid / 088-320000)',
        status: 'Referred',
        cedec_notes: 'Reach candidate at sentinel@example.invalid or (088) 320-000',
        employer_notes: 'Follow up at https://emp-sentinel.example.invalid',
        referred_by: 'CEDeC Officer 5C1a',
        referred_at: now,
        updated_at: now,
      }
    );

    const empVerifiedToken = (
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'hr@verified-partner.my', password: 'EmployerPass2026!' },
      })
    ).json.token as string;

    const empIneligibleToken = (
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'hr@pending-partner.my', password: 'EmployerPass2026!' },
      })
    ).json.token as string;

    const gradToken = (
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'sentinel.grad@example.invalid', password: 'EmployerPass2026!' },
      })
    ).json.token as string;

    const cedecToken = (
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'officer5c1a@ums.edu.my', password: 'EmployerPass2026!' },
      })
    ).json.token as string;

    // 1. SEC-5C-001: Employer masked discovery (GET /api/graduates) strips EVERY sentinel & inactive extended field
    const empDiscovery = await apiRequest('/api/graduates', { token: empVerifiedToken });
    assert.equal(empDiscovery.status, 200);
    assert.equal(empDiscovery.json.graduates.length, 1);
    const discoveryJson = JSON.stringify(empDiscovery.json.graduates[0]);
    for (const sentinel of [
      'sentinel@example.invalid',
      'sentinel.grad@example.invalid',
      '013-8824190',
      '882 4190',
      '088-320000',
      '320-000',
      'faculty-sentinel.example.invalid',
      'wa.me/60138824190',
      'linkedin.com/in/sentinel-grad',
      'mycv.my/sentinel',
      '9123 4567',
      'github.com/sentinel-grad',
      'portfolio-sentinel.example.invalid',
      'academic_stage',
      'opportunity_preference',
      'headline',
    ]) {
      assert.equal(discoveryJson.includes(sentinel), false, `Masked discovery leaked "${sentinel}": ${discoveryJson}`);
    }
    assert.equal(empDiscovery.json.graduates[0].preferred_location.includes('Kota Kinabalu'), true);
    assert.equal(empDiscovery.json.graduates[0].technical_skills.includes('Node.js'), true);

    // 2. SEC-5C-002 (Eligible + consented): Verified company receives full authorised referral workflow
    const verifiedRefsBefore = await apiRequest('/api/referrals', { token: empVerifiedToken });
    assert.equal(verifiedRefsBefore.status, 200);
    assert.equal(verifiedRefsBefore.json.referrals[0].graduate_email, 'sentinel.grad@example.invalid');
    assert.equal(verifiedRefsBefore.json.referrals[0].graduate_phone, '013-8824190');
    assert.equal(verifiedRefsBefore.json.referrals[0].cedec_notes.includes('sentinel@example.invalid'), true);

    // 3. SEC-5C-002 (Ineligible employer): pending, revoked, missing background_checked, placeholder LOI all get restricted projection with ZERO direct or indirect sentinel leakage
    const ineligibleStates: Array<{
      label: string;
      verification_status: 'pending' | 'revoked' | 'verified';
      background_checked: boolean;
      loi_reference: string;
    }> = [
      { label: 'pending', verification_status: 'pending', background_checked: false, loi_reference: 'LOI-PENDING-001' },
      { label: 'revoked', verification_status: 'revoked', background_checked: true, loi_reference: 'LOI-UMS-2026-002' },
      { label: 'missing_background_check', verification_status: 'verified', background_checked: false, loi_reference: 'LOI-UMS-2026-003' },
      { label: 'placeholder_loi', verification_status: 'verified', background_checked: true, loi_reference: 'TBD' },
    ];

    for (const state of ineligibleStates) {
      mock.state.tables.companies[1].verification_status = state.verification_status;
      mock.state.tables.companies[1].background_checked = state.background_checked;
      mock.state.tables.companies[1].loi_reference = state.loi_reference;

      const refsRes = await apiRequest('/api/referrals', { token: empIneligibleToken });
      assert.equal(refsRes.status, 200, `Expected 200 restricted referral list for ${state.label}`);
      assert.equal(refsRes.json.referrals.length, 1);
      const restrictedRef = refsRes.json.referrals[0];
      assert.equal('graduate_email' in restrictedRef, false, `graduate_email leaked in ${state.label}`);
      assert.equal('graduate_phone' in restrictedRef, false, `graduate_phone leaked in ${state.label}`);
      assert.equal(restrictedRef.graduate_name, 'Restricted Candidate Record');
      assert.equal(restrictedRef.cedec_notes, '');
      assert.equal(restrictedRef.employer_notes, '');
      assert.deepEqual(restrictedRef.graduate_skills, []);
      assert.equal(restrictedRef.graduate_fyp_title, '');
      assert.equal(restrictedRef.graduate_internship_org, '');

      const serialized = JSON.stringify(restrictedRef);
      for (const sentinel of [
        'sentinel@example.invalid',
        'sentinel.grad@example.invalid',
        '013-8824190',
        '088-320000',
        '320-000',
        'emp-sentinel.example.invalid',
        'intern-sentinel.example.invalid',
        'wa.me/60138824190',
      ]) {
        assert.equal(serialized.includes(sentinel), false, `Restricted referral (${state.label}) leaked "${sentinel}": ${serialized}`);
      }

      // PATCH /api/referrals/:id is blocked (403) for ineligible employer
      const patchBlocked = await apiRequest('/api/referrals/ref-ineligible-1', {
        method: 'PATCH',
        token: empIneligibleToken,
        body: { status: 'Shortlisted' },
      });
      assert.equal(patchBlocked.status, 403, `Expected 403 PATCH for ${state.label}`);
    }

    // 4. SEC-5C-002 (Eligible employer AFTER graduate withdraws account_consent):
    // Both GET /api/referrals AND PATCH /api/referrals/:id return restricted projection with ZERO sentinel leakage
    const withdrawRes = await apiRequest('/api/graduates/grad-sentinel-1', {
      method: 'PATCH',
      token: gradToken,
      body: { account_consent: false },
    });
    assert.equal(withdrawRes.status, 200);
    assert.equal(withdrawRes.json.profile.account_consent, false);

    const refsAfterWithdraw = await apiRequest('/api/referrals', { token: empVerifiedToken });
    assert.equal(refsAfterWithdraw.status, 200);
    const refAfterWithdraw = refsAfterWithdraw.json.referrals[0];
    assert.equal('graduate_email' in refAfterWithdraw, false);
    assert.equal('graduate_phone' in refAfterWithdraw, false);
    assert.equal(refAfterWithdraw.graduate_name, 'Restricted Candidate Record');
    assert.equal(refAfterWithdraw.cedec_notes, '');
    assert.equal(refAfterWithdraw.employer_notes, '');
    assert.deepEqual(refAfterWithdraw.graduate_skills, []);
    assert.equal(refAfterWithdraw.graduate_fyp_title, '');
    assert.equal(refAfterWithdraw.graduate_internship_org, '');
    const getWithdrawnJson = JSON.stringify(refAfterWithdraw);
    for (const sentinel of [
      'sentinel@example.invalid',
      'sentinel.grad@example.invalid',
      '013-8824190',
      '882 4190',
      '088-320000',
      'cedec-sentinel.example.invalid',
      'intern-sentinel.example.invalid',
      'wa.me/60138824190',
    ]) {
      assert.equal(getWithdrawnJson.includes(sentinel), false, `GET /api/referrals after consent withdrawal leaked "${sentinel}"`);
    }

    const patchAfterWithdraw = await apiRequest('/api/referrals/ref-verified-1', {
      method: 'PATCH',
      token: empVerifiedToken,
      body: { status: 'Declined', employer_notes: 'Should not leak back sentinel@example.invalid' },
    });
    assert.equal(patchAfterWithdraw.status, 200);
    const patchedRestricted = patchAfterWithdraw.json.referral;
    assert.equal('graduate_email' in patchedRestricted, false);
    assert.equal('graduate_phone' in patchedRestricted, false);
    assert.equal(patchedRestricted.graduate_name, 'Restricted Candidate Record');
    assert.equal(patchedRestricted.cedec_notes, '');
    assert.equal(patchedRestricted.employer_notes, '');
    assert.equal(JSON.stringify(patchedRestricted).includes('sentinel@example.invalid'), false);
    assert.equal(JSON.stringify(patchedRestricted).includes('013-8824190'), false);
    assert.equal(JSON.stringify(patchedRestricted).includes('088-320000'), false);

    // 5. CEDeC officer and graduate own-referral workflows remain intact (no regression)
    const cedecRefs = await apiRequest('/api/referrals', { token: cedecToken });
    assert.equal(cedecRefs.status, 200);
    assert.equal(cedecRefs.json.referrals.length, 2);
    assert.equal(cedecRefs.json.referrals[0].graduate_email, 'sentinel.grad@example.invalid');

    const gradRefs = await apiRequest('/api/referrals', { token: gradToken });
    assert.equal(gradRefs.status, 200);
    assert.equal(gradRefs.json.referrals.length, 2);
    assert.equal(gradRefs.json.referrals[0].company_name, 'Verified Partner Sdn Bhd');

    // Stored DB profile record was NOT mutated by employer preview scrubbing
    assert.equal(
      mock.state.tables.graduate_profiles[0].preferred_location,
      'Contact sentinel@example.invalid in Kota Kinabalu'
    );
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('20. Step 5C.1a (SEC-5C-003 & Section 6): Strict explicit Boolean consent validation on registration and profile updates, zero DB mutation on rejection, non-reflecting errors, and log redaction', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1a_sec003';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const baseRegPayload = {
      full_name: 'Consent Test Graduate',
      password: 'ValidPassword2026!',
      institution: 'Universiti Malaysia Sabah (UMS)',
      qualification_level: 'Bachelor Degree',
      programme: 'Computer Science',
      graduation_year: 2026,
    };

    // All invalid consent payloads MUST be rejected with 400 and ZERO DB writes
    const invalidConsentPayloads: Array<{ label: string; extra: Record<string, unknown> }> = [
      { label: 'missing_both', extra: {} },
      { label: 'account_consent_false', extra: { account_consent: false } },
      { label: 'pdpa_consent_false', extra: { pdpa_consent: false } },
      { label: 'account_consent_string_true', extra: { account_consent: 'true' } },
      { label: 'account_consent_string_false', extra: { account_consent: 'false' } },
      { label: 'account_consent_string_zero', extra: { account_consent: '0' } },
      { label: 'account_consent_number_1', extra: { account_consent: 1 } },
      { label: 'account_consent_number_0', extra: { account_consent: 0 } },
      { label: 'account_consent_null', extra: { account_consent: null } },
      { label: 'account_consent_object', extra: { account_consent: {} } },
      { label: 'account_consent_array', extra: { account_consent: [] } },
      { label: 'pdpa_consent_string_false', extra: { pdpa_consent: 'false' } },
      { label: 'pdpa_consent_number_1', extra: { pdpa_consent: 1 } },
      { label: 'conflicting_true_false', extra: { account_consent: true, pdpa_consent: false } },
      { label: 'conflicting_false_true', extra: { account_consent: false, pdpa_consent: true } },
      { label: 'malformed_preview_string', extra: { account_consent: true, employer_preview_consent: 'true' } },
      { label: 'malformed_preview_number', extra: { account_consent: true, employer_preview_consent: 1 } },
      { label: 'malformed_preview_null', extra: { account_consent: true, employer_preview_consent: null } },
    ];

    for (let i = 0; i < invalidConsentPayloads.length; i++) {
      resetAllRateLimits();
      const { label, extra } = invalidConsentPayloads[i];
      const reqCountBefore = mock.state.requestLog.length;
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          ...baseRegPayload,
          email: `invalid.consent.${i}@example.invalid`,
          ...extra,
        },
      });
      assert.equal(res.status, 400, `Expected 400 for registration consent case "${label}", got ${res.status}`);
      assert.equal(mock.state.tables.users.length, 0, `DB users mutated on rejected case "${label}"`);
      assert.equal(mock.state.tables.graduate_profiles.length, 0, `DB profiles mutated on rejected case "${label}"`);
      assert.equal(mock.state.requestLog.length, reqCountBefore, `Unexpected DB request made on rejected case "${label}"`);
    }

    // Section 6: Unknown key rejection MUST NOT echo untrusted key name or value in error response
    resetAllRateLimits();
    const unknownKeyRes = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        ...baseRegPayload,
        email: 'unknown.key@example.invalid',
        account_consent: true,
        UNTESTED_SENTINEL_KEY_XYZ: 'UNTRUSTED_SENTINEL_VALUE_999',
      },
    });
    assert.equal(unknownKeyRes.status, 400);
    const unknownKeyText = JSON.stringify(unknownKeyRes.json);
    assert.equal(unknownKeyText.includes('UNTESTED_SENTINEL_KEY_XYZ'), false);
    assert.equal(unknownKeyText.includes('UNTRUSTED_SENTINEL_VALUE_999'), false);

    // Valid registrations: account_consent: true, legacy pdpa_consent: true, and matching both + explicit boolean employer_preview_consent
    resetAllRateLimits();
    const validAccountOnly = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        ...baseRegPayload,
        email: 'valid.account@example.invalid',
        account_consent: true,
      },
    });
    assert.equal(validAccountOnly.status, 201);
    assert.equal(validAccountOnly.json.profile.account_consent, true);
    assert.equal(validAccountOnly.json.profile.employer_preview_consent, false);

    resetAllRateLimits();
    const validLegacyPdpa = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        ...baseRegPayload,
        email: 'valid.pdpa@example.invalid',
        pdpa_consent: true,
        employer_preview_consent: true,
      },
    });
    assert.equal(validLegacyPdpa.status, 201);
    assert.equal(validLegacyPdpa.json.profile.account_consent, true);
    assert.equal(validLegacyPdpa.json.profile.employer_preview_consent, true);

    resetAllRateLimits();
    const validBothMatching = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        ...baseRegPayload,
        email: 'valid.both@example.invalid',
        account_consent: true,
        pdpa_consent: true,
        employer_preview_consent: false,
      },
    });
    assert.equal(validBothMatching.status, 201);
    assert.equal(validBothMatching.json.profile.account_consent, true);
    assert.equal(validBothMatching.json.profile.employer_preview_consent, false);

    // Malformed consent updates on PUT and PATCH /api/graduates/:id MUST be rejected with 400 & zero DB mutation
    const ownerToken = validAccountOnly.json.token as string;
    const ownerGradId = validAccountOnly.json.profile.id as string;
    const storedBefore = { ...mock.state.tables.graduate_profiles.find((g) => g.id === ownerGradId) };

    for (const method of ['PATCH', 'PUT'] as const) {
      for (const badBody of [
        { account_consent: 'false' },
        { account_consent: 'true' },
        { account_consent: 0 },
        { account_consent: 1 },
        { account_consent: null },
        { employer_preview_consent: 'true' },
        { employer_preview_consent: 1 },
        { employer_preview_consent: null },
      ]) {
        const badRes = await apiRequest(`/api/graduates/${ownerGradId}`, {
          method,
          token: ownerToken,
          body: badBody,
        });
        assert.equal(badRes.status, 400, `Expected 400 for ${method} with ${JSON.stringify(badBody)}`);
      }
    }

    // Unknown key on PATCH /api/graduates/:id must NOT reflect untrusted key/value
    const badPatchKey = await apiRequest(`/api/graduates/${ownerGradId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { ATTACKER_KEY_SENTINEL: 'ATTACKER_VAL_SENTINEL' },
    });
    assert.equal(badPatchKey.status, 400);
    assert.equal(JSON.stringify(badPatchKey.json).includes('ATTACKER_KEY_SENTINEL'), false);
    assert.equal(JSON.stringify(badPatchKey.json).includes('ATTACKER_VAL_SENTINEL'), false);

    // Confirm zero DB mutation occurred across all rejected profile updates
    const storedAfter = mock.state.tables.graduate_profiles.find((g) => g.id === ownerGradId);
    assert.equal(storedAfter.account_consent, storedBefore.account_consent);
    assert.equal(storedAfter.employer_preview_consent, storedBefore.employer_preview_consent);
    assert.equal(storedAfter.updated_at, storedBefore.updated_at);

    // Omitting consent fields during valid PATCH preserves existing consent values
    const preserveRes = await apiRequest(`/api/graduates/${ownerGradId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { preferred_location: 'Sandakan' },
    });
    assert.equal(preserveRes.status, 200);
    assert.equal(preserveRes.json.profile.account_consent, true);
    assert.equal(preserveRes.json.profile.employer_preview_consent, false);

    // Server log sanitizer strips emails, JWTs, Bearer tokens, and Supabase keys
    const sanitizedLog = sanitizeServerLogMessage(
      new Error(
        'DB error for sentinel@example.invalid with Bearer secretToken123 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.sig12345678 and sb_secret_ABCDEF123456'
      )
    );
    assert.equal(sanitizedLog.includes('sentinel@example.invalid'), false);
    assert.equal(sanitizedLog.includes('secretToken123'), false);
    assert.equal(sanitizedLog.includes('eyJhbGciOiJIUzI1NiJ9'), false);
    assert.equal(sanitizedLog.includes('sb_secret_ABCDEF123456'), false);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('21. Step 5C.1a (SEC-5C-004): Consistent 4-combination consent matrix and consent-withdrawal / company-revocation enforcement across mocked PostgREST and isolated demo workspaces', async () => {
  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c1a_sec004';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const now = '2026-12-23T07:00:00.000Z';
    const pwHash = hashPassword('MatrixPass2026!');

    mock.state.tables.companies.push({
      id: 'comp-matrix-1',
      name: 'Matrix Partner Sdn Bhd',
      industry_sector: 'Engineering',
      location: 'Kota Kinabalu',
      contact_person: 'HR Matrix',
      contact_email: 'hr@matrix.my',
      contact_phone: '088-400100',
      verification_status: 'verified',
      loi_reference: 'LOI-MATRIX-2026',
      background_checked: true,
      safety_scope_notes: 'Approved partner.',
      reviewed_by: 'CEDeC Officer',
      reviewed_at: now,
      revocation_reason: '',
      created_at: now,
    });

    mock.state.tables.users.push({
      id: 'user-matrix-emp',
      email: 'hr@matrix.my',
      password_hash: pwHash,
      full_name: 'Matrix HR',
      role: 'employer',
      company_id: 'comp-matrix-1',
      pdpa_consent: true,
      pdpa_consent_at: now,
      created_at: now,
      is_demo: false,
    });

    const combos: Array<{ id: string; account_consent: boolean; employer_preview_consent: boolean }> = [
      { id: 'grad-tt', account_consent: true, employer_preview_consent: true },
      { id: 'grad-tf', account_consent: true, employer_preview_consent: false },
      { id: 'grad-ft', account_consent: false, employer_preview_consent: true },
      { id: 'grad-ff', account_consent: false, employer_preview_consent: false },
    ];

    for (const c of combos) {
      mock.state.tables.graduate_profiles.push({
        id: c.id,
        user_id: `user-${c.id}`,
        full_name: `Graduate ${c.id}`,
        email: `${c.id}@example.invalid`,
        phone: '013-8824190',
        institution: 'UMS',
        faculty: 'Engineering',
        qualification_level: 'Bachelor Degree',
        programme: 'Software Engineering',
        graduation_year: 2026,
        transcript_status: 'Official Transcript Available',
        technical_skills: ['TypeScript'],
        practical_skills: [],
        soft_skills: [],
        fyp_title: `Project ${c.id}`,
        fyp_summary: '',
        fyp_not_applicable: false,
        internship_org: 'Tech Co',
        internship_role: 'Intern',
        internship_summary: '',
        internship_not_applicable: false,
        certifications: [],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Software',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediate',
        experience_years: 'Fresh Graduate (No work experience yet)',
        expected_salary_rm: 3000,
        languages: ['English'],
        portfolio_url: '',
        career_summary: 'Summary',
        account_consent: c.account_consent,
        employer_preview_consent: c.employer_preview_consent,
        completion_score: 90,
        updated_at: now,
      });
    }

    const empToken = (
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'hr@matrix.my', password: 'MatrixPass2026!' },
      })
    ).json.token as string;

    // 1. Unreferred discovery (GET /api/graduates): ONLY (true, true) is visible
    const listRes = await apiRequest('/api/graduates', { token: empToken });
    assert.equal(listRes.status, 200);
    assert.equal(
      listRes.json.graduates.length,
      1,
      'Only account_consent=true AND employer_preview_consent=true may appear in masked discovery'
    );
    assert.match(listRes.json.graduates[0].id, /^preview-[0-9a-f]{16}$/);
    assert.match(listRes.json.graduates[0].full_name, /^Candidate #[0-9A-F]{6}$/);

    // 2. Direct detail (GET /api/graduates/:id) without referral: ONLY (true, true) returns 200 masked; all other 3 combos return 403
    const ttDetail = await apiRequest('/api/graduates/grad-tt', { token: empToken });
    assert.equal(ttDetail.status, 200);
    assert.equal(ttDetail.json.profile.is_masked_preview, true);

    for (const deniedId of ['grad-tf', 'grad-ft', 'grad-ff']) {
      const deniedRes = await apiRequest(`/api/graduates/${deniedId}`, { token: empToken });
      assert.equal(deniedRes.status, 403, `Expected 403 for unreferred ${deniedId}`);
    }

    // 3. Add referrals for all 4 combos: ONLY account_consent=true (grad-tt, grad-tf) get authorised referral detail & contact;
    // (false, true) and (false, false) get 403 on GET /api/graduates/:id and restricted projection on GET/PATCH /api/referrals
    for (const c of combos) {
      mock.state.tables.referrals.push({
        id: `ref-${c.id}`,
        graduate_id: c.id,
        company_id: 'comp-matrix-1',
        recommended_position: 'Engineer',
        status: 'Referred',
        cedec_notes: `Notes for ${c.id}: ${c.id}@example.invalid`,
        employer_notes: '',
        referred_by: 'CEDeC Officer',
        referred_at: now,
        updated_at: now,
      });
    }

    for (const allowedId of ['grad-tt', 'grad-tf']) {
      const refDetail = await apiRequest(`/api/graduates/${allowedId}`, { token: empToken });
      assert.equal(refDetail.status, 200);
      assert.equal(refDetail.json.profile.is_masked_preview, false);
      assert.equal(refDetail.json.profile.email, `${allowedId}@example.invalid`);
    }
    for (const blockedId of ['grad-ft', 'grad-ff']) {
      const refDetail = await apiRequest(`/api/graduates/${blockedId}`, { token: empToken });
      assert.equal(refDetail.status, 403, `Referred ${blockedId} with account_consent=false must return 403`);
    }

    const allRefs = await apiRequest('/api/referrals', { token: empToken });
    assert.equal(allRefs.status, 200);
    const byGrad = new Map<string, any>(allRefs.json.referrals.map((r: any) => [r.graduate_id, r]));
    assert.equal(byGrad.get('grad-tt').graduate_email, 'grad-tt@example.invalid');
    assert.equal(byGrad.get('grad-tf').graduate_email, 'grad-tf@example.invalid');
    assert.equal('graduate_email' in byGrad.get('grad-ft'), false);
    assert.equal(byGrad.get('grad-ft').cedec_notes, '');
    assert.equal(byGrad.get('grad-ft').graduate_name, 'Restricted Candidate Record');
    assert.equal('graduate_email' in byGrad.get('grad-ff'), false);
    assert.equal(byGrad.get('grad-ff').cedec_notes, '');

    // 4. Company revocation immediately revokes BOTH discovery, referred profile detail, and referral contact/notes
    mock.state.tables.companies[0].verification_status = 'revoked';
    const revokedList = await apiRequest('/api/graduates', { token: empToken });
    assert.equal(revokedList.status, 200);
    assert.deepEqual(revokedList.json.graduates, []);
    assert.equal((await apiRequest('/api/graduates/grad-tt', { token: empToken })).status, 403);
    const revokedRefs = await apiRequest('/api/referrals', { token: empToken });
    assert.equal(revokedRefs.status, 200);
    for (const r of revokedRefs.json.referrals) {
      assert.equal('graduate_email' in r, false);
      assert.equal(r.cedec_notes, '');
      assert.equal(r.graduate_name, 'Restricted Candidate Record');
    }

    // 5. Demo workspace parity: graduate withdraws account_consent while keeping employer_preview_consent=true ->
    // demo employer immediately loses masked discovery, loses GET /api/graduates/:id, and gets restricted referral summary
    const reqCountBeforeDemo = mock.state.requestLog.length;
    const demoGrad = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demoGrad.status, 200);
    const demoGradToken = demoGrad.json.token as string;
    const demoGradId = demoGrad.json.profile.id as string;

    // Set account_consent=false, employer_preview_consent=true in isolated demo workspace
    const demoToggle = await apiRequest(`/api/graduates/${demoGradId}`, {
      method: 'PATCH',
      token: demoGradToken,
      body: { account_consent: false, employer_preview_consent: true },
    });
    assert.equal(demoToggle.status, 200);
    assert.equal(demoToggle.json.profile.account_consent, false);
    assert.equal(demoToggle.json.profile.employer_preview_consent, true);

    const demoEmp = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: demoGradToken,
      body: { role: 'employer', fresh: false },
    });
    assert.equal(demoEmp.status, 200);
    const demoEmpToken = demoEmp.json.token as string;

    // Aisyah (account_consent=false, employer_preview_consent=true) MUST NOT appear in demo employer discovery
    const demoDiscovery = await apiRequest('/api/graduates', { token: demoEmpToken });
    assert.equal(demoDiscovery.status, 200);
    assert.equal(
      demoDiscovery.json.graduates.some((g: any) => g.id === demoGradId),
      false,
      'Demo graduate with account_consent=false must not appear in masked discovery even if employer_preview_consent=true'
    );
    // Direct detail MUST return 403
    assert.equal((await apiRequest(`/api/graduates/${demoGradId}`, { token: demoEmpToken })).status, 403);
    // Referred record in demo workspace MUST return restricted projection
    const demoRefs = await apiRequest('/api/referrals', { token: demoEmpToken });
    assert.equal(demoRefs.status, 200);
    const aisyahDemoRef = demoRefs.json.referrals.find((r: any) => r.graduate_id === demoGradId);
    assert.ok(aisyahDemoRef);
    assert.equal('graduate_email' in aisyahDemoRef, false);
    assert.equal(aisyahDemoRef.graduate_name, 'Restricted Candidate Record');
    assert.equal(aisyahDemoRef.cedec_notes, '');

    // Zero PostgREST calls occurred during demo checks
    assert.equal(mock.state.requestLog.length, reqCountBeforeDemo);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('23. Step 5C.2 (26A): Extended profile API enforces strict owner-only access, rejects protected/legacy/unknown keys without echoing names, and preserves partial updates', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c2_authz_test_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const now = new Date().toISOString();
    const pwHash = hashPassword('OwnerPass2026!');

    // Seed: Owner Grad, Other Grad, CEDeC Officer, Verified Employer
    mock.state.tables.users.push(
      {
        id: 'user-5c2-owner',
        email: 'owner.5c2@example.invalid',
        password_hash: pwHash,
        full_name: 'Owner Student',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-5c2-other',
        email: 'other.5c2@example.invalid',
        password_hash: pwHash,
        full_name: 'Other Graduate',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-5c2-cedec',
        email: 'officer.5c2@ums.edu.my',
        password_hash: pwHash,
        full_name: 'CEDeC Officer',
        role: 'cedec_admin',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-5c2-emp',
        email: 'hr.5c2@example.invalid',
        password_hash: pwHash,
        full_name: 'Employer HR',
        role: 'employer',
        company_id: 'comp-5c2-1',
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      }
    );

    mock.state.tables.companies.push({
      id: 'comp-5c2-1',
      name: 'Borneo Verified Tech',
      industry_sector: 'Engineering',
      location: 'Kota Kinabalu',
      contact_person: 'Employer HR',
      contact_email: 'hr.5c2@example.invalid',
      contact_phone: '088-0000101',
      verification_status: 'verified',
      background_checked: true,
      loi_reference: 'UMS-LOI-5C2-01',
      safety_scope_notes: 'Verified',
      reviewed_by: 'CEDeC Officer',
      reviewed_at: now,
      revocation_reason: '',
      created_at: now,
    });

    mock.state.tables.graduate_profiles.push({
      id: 'grad-5c2-owner',
      user_id: 'user-5c2-owner',
      full_name: 'Owner Student',
      email: 'owner.5c2@example.invalid',
      phone: '013-0000101',
      institution: 'Universiti Malaysia Sabah (UMS)',
      faculty: 'Faculty of Computing and Informatics',
      qualification_level: 'Bachelor Degree',
      programme: 'Software Engineering',
      graduation_year: 2026,
      transcript_status: 'Official Transcript Available',
      technical_skills: ['TypeScript'],
      practical_skills: [],
      soft_skills: [],
      fyp_title: 'Legacy FYP Title',
      fyp_summary: 'Legacy FYP Summary',
      fyp_not_applicable: false,
      internship_org: 'Legacy Internship Org',
      internship_role: 'Intern',
      internship_summary: 'Legacy Internship Summary',
      internship_not_applicable: false,
      certifications: ['Legacy Cert'],
      employment_status: 'Looking for STEM/TVET Job',
      employment_status_updated_at: now,
      preferred_field: 'Software',
      preferred_location: 'Kota Kinabalu',
      availability: 'Immediate',
      experience_years: 'Fresh Graduate (No work experience yet)',
      expected_salary_rm: 3200,
      languages: ['English', 'Bahasa Melayu'],
      portfolio_url: 'https://portfolio.example.invalid',
      career_summary: 'Legacy career summary.',
      account_consent: true,
      employer_preview_consent: true,
      completion_score: 90,
      updated_at: now,
      academic_stage: null,
      opportunity_preference: null,
      expected_graduation_month: null,
      cgpa: null,
      cgpa_scale: null,
      headline: '',
      current_location: '',
      linkedin_url: '',
      github_url: '',
      other_links: [],
      additional_education: [],
      work_experiences: [],
      projects: [],
      activities_awards: [],
      detailed_certifications: [],
    });

    const loginToken = async (email: string) =>
      (
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email, password: 'OwnerPass2026!' },
        })
      ).json.token as string;

    const ownerToken = await loginToken('owner.5c2@example.invalid');
    const otherToken = await loginToken('other.5c2@example.invalid');
    const cedecToken = await loginToken('officer.5c2@ums.edu.my');
    const empToken = await loginToken('hr.5c2@example.invalid');

    // Unauthenticated rejected (401)
    assert.equal((await apiRequest('/api/graduates/grad-5c2-owner/extended')).status, 401);
    assert.equal(
      (
        await apiRequest('/api/graduates/grad-5c2-owner/extended', {
          method: 'PATCH',
          body: { headline: 'No Auth' },
        })
      ).status,
      401
    );

    // Other graduate, CEDeC officer, and Employer rejected (403) on GET and PATCH
    for (const token of [otherToken, cedecToken, empToken]) {
      assert.equal((await apiRequest('/api/graduates/grad-5c2-owner/extended', { token })).status, 403);
      assert.equal(
        (
          await apiRequest('/api/graduates/grad-5c2-owner/extended', {
            method: 'PATCH',
            token,
            body: { headline: 'Unauthorized Edit' },
          })
        ).status,
        403
      );
    }

    // Owner GET succeeds with exact allowlisted extended fields only
    const getOwn = await apiRequest('/api/graduates/grad-5c2-owner/extended', { token: ownerToken });
    assert.equal(getOwn.status, 200);
    assert.ok(getOwn.json.extended);
    assert.equal(getOwn.json.extended.headline, '');
    assert.equal('email' in getOwn.json.extended, false);
    assert.equal('user_id' in getOwn.json.extended, false);
    assert.equal('password_hash' in getOwn.json.extended, false);

    // Owner PATCH rejects protected, legacy, private, and unknown keys without echoing untrusted key names
    for (const badBody of [
      { role: 'cedec_admin' },
      { user_id: 'user-5c2-other' },
      { full_name: 'Legacy Name Via Extended' },
      { professional_references: [] },
      { profile_photo_path: 'graduates/grad-5c2-owner/p.webp' },
      { untrusted_secret_probe_xyz: 'evil' },
    ]) {
      const rejected = await apiRequest('/api/graduates/grad-5c2-owner/extended', {
        method: 'PATCH',
        token: ownerToken,
        body: badBody,
      });
      assert.equal(rejected.status, 400);
      assert.equal(
        JSON.stringify(rejected.json).includes('untrusted_secret_probe_xyz'),
        false,
        'Error response must never echo untrusted client property names'
      );
    }

    // Legacy PATCH /api/graduates/:id MUST still reject extended fields (Step 5C.1a guard preserved)
    const legacyRejectExt = await apiRequest('/api/graduates/grad-5c2-owner', {
      method: 'PATCH',
      token: ownerToken,
      body: { headline: 'Blocked on legacy route' },
    });
    assert.equal(legacyRejectExt.status, 400);

    // Owner valid PATCH updates extended fields while preserving untouched legacy & extended fields
    const patch1 = await apiRequest('/api/graduates/grad-5c2-owner/extended', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        academic_stage: 'final_year_student',
        opportunity_preference: 'internship',
        expected_graduation_month: '2026-10',
        cgpa: 3.72,
        cgpa_scale: 4.0,
        headline: 'Final-Year Software Engineering Student | Sabah',
        current_location: 'Kota Kinabalu, Sabah',
      },
    });
    assert.equal(patch1.status, 200);
    assert.equal(patch1.json.extended.academic_stage, 'final_year_student');
    assert.equal(patch1.json.extended.cgpa, 3.72);
    assert.equal(patch1.json.extended.cgpa_scale, 4.0);

    // Partial CGPA update preserves unchanged cgpa_scale (4.0) and validates the merged pair
    const patchCgpaOnly = await apiRequest('/api/graduates/grad-5c2-owner/extended', {
      method: 'PATCH',
      token: ownerToken,
      body: { cgpa: 3.85 },
    });
    assert.equal(patchCgpaOnly.status, 200);
    assert.equal(patchCgpaOnly.json.extended.cgpa, 3.85);
    assert.equal(patchCgpaOnly.json.extended.cgpa_scale, 4.0);
    assert.equal(patchCgpaOnly.json.extended.headline, 'Final-Year Software Engineering Student | Sabah');

    // Invalid partial CGPA (> existing scale 4.0) fails with 400 and causes ZERO DB mutation
    const patchInvalidCgpa = await apiRequest('/api/graduates/grad-5c2-owner/extended', {
      method: 'PATCH',
      token: ownerToken,
      body: { cgpa: 4.5, headline: 'Should Not Persist' },
    });
    assert.equal(patchInvalidCgpa.status, 400);
    assert.equal(mock.state.tables.graduate_profiles[0].cgpa, 3.85);
    assert.equal(
      mock.state.tables.graduate_profiles[0].headline,
      'Final-Year Software Engineering Student | Sabah'
    );
    // Untouched legacy fields remain completely intact
    assert.equal(mock.state.tables.graduate_profiles[0].fyp_title, 'Legacy FYP Title');
    assert.equal(mock.state.tables.graduate_profiles[0].employment_status, 'Looking for STEM/TVET Job');
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('24. Step 5C.2 (26B & 26C): Extended field validation, NUMERIC(5,2) CGPA, 160 KB merged budget, and full structured CRUD across all 6 arrays', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const demo = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'graduate', fresh: true },
  });
  assert.equal(demo.status, 200);
  const token = demo.json.token as string;
  const gradId = demo.json.profile.id as string;

  // All 5 academic_stage values & null accepted
  for (const stage of [
    'active_student',
    'final_year_student',
    'fresh_graduate',
    'experienced_alumni',
    'continuing_studies',
    null,
  ]) {
    const res = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { academic_stage: stage },
    });
    assert.equal(res.status, 200, `academic_stage=${stage} must succeed`);
    assert.equal(res.json.extended.academic_stage, stage);
  }

  // All 5 opportunity_preference values & null accepted
  for (const pref of [
    'internship',
    'full_time',
    'part_time',
    'open_to_multiple',
    'not_currently_seeking',
    null,
  ]) {
    const res = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { opportunity_preference: pref },
    });
    assert.equal(res.status, 200, `opportunity_preference=${pref} must succeed`);
    assert.equal(res.json.extended.opportunity_preference, pref);
  }

  // Invalid academic_stage, opportunity_preference, expected_graduation_month, CGPA >2 decimals, unsafe URLs, MyKad rejected
  for (const invalidBody of [
    { academic_stage: 'invalid_stage' },
    { opportunity_preference: 'invalid_pref' },
    { expected_graduation_month: '2026-13' },
    { expected_graduation_month: '2026/06' },
    { cgpa: 3.756, cgpa_scale: 4.0 },
    { cgpa: 3.7, cgpa_scale: 4.125 },
    { cgpa: 4.2, cgpa_scale: 4.0 },
    { headline: 'H'.repeat(121) },
    { current_location: 'L'.repeat(121) },
    { headline: 'Candidate 990101-12-5432 Sabah' },
    { linkedin_url: 'javascript:alert(1)' },
    { github_url: 'data:text/html,<script>' },
    { other_links: [{ id: 'l1', label: 'Bad', url: 'vbscript:msgbox(1)' }] },
    {
      projects: [
        { id: 'dup', title: 'P1', category: 'academic' },
        { id: 'dup', title: 'P2', category: 'personal' },
      ],
    },
    {
      projects: [
        { id: 'p1', title: 'P1', category: 'academic', unexpected_nested: 'bad' },
      ],
    },
    {
      work_experiences: [
        {
          id: 'w1',
          organisation: 'Org',
          position: 'Role',
          experience_type: 'internship',
          start_month: '2026-06',
          end_month: '2025-12',
          is_current: false,
        },
      ],
    },
    {
      other_links: Array.from({ length: 4 }, (_, i) => ({
        id: `ol-${i}`,
        label: `Link ${i}`,
        url: `https://example.invalid/${i}`,
      })),
    },
    {
      additional_education: Array.from({ length: 6 }, (_, i) => ({
        id: `ed-${i}`,
        institution: 'UMS',
        qualification: 'Diploma',
        programme: 'IT',
        start_month: '2020-01',
        end_month: '2022-01',
        is_current: false,
      })),
    },
  ]) {
    const bad = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: invalidBody,
    });
    assert.equal(bad.status, 400, `Expected 400 for invalid body: ${JSON.stringify(invalidBody)}`);
  }

  // Full structured CRUD create across all 6 arrays + persistence on GET reload
  const createAll = await apiRequest(`/api/graduates/${gradId}/extended`, {
    method: 'PATCH',
    token,
    body: {
      additional_education: [
        {
          id: 'edu-5c2-1',
          institution: 'Politeknik Kota Kinabalu',
          qualification: 'Diploma in Electronic Engineering',
          programme: 'Electronic Engineering',
          start_month: '2020-07',
          end_month: '2023-06',
          is_current: false,
          cgpa: 3.81,
          cgpa_scale: 4.0,
          relevant_coursework: ['Digital Systems', 'Embedded C'],
          academic_honours: 'Dean List',
        },
      ],
      work_experiences: [
        {
          id: 'work-5c2-1',
          organisation: 'Sabah Solar Works',
          position: 'Engineering Intern',
          experience_type: 'internship',
          location: 'Kota Kinabalu',
          start_month: '2025-06',
          end_month: '2025-11',
          is_current: false,
          description: 'Supported solar inverter diagnostics.',
          highlights: ['Automated daily sensor logs'],
        },
      ],
      projects: [
        {
          id: 'proj-5c2-1',
          title: 'Grid Telemetry Monitor',
          role: 'Full-Stack Developer',
          category: 'industry',
          start_month: '2025-09',
          end_month: null,
          is_ongoing: true,
          description: 'Tracks solar voltage drift.',
          technologies: ['TypeScript', 'React'],
          url: 'https://github.com/example-student/grid-monitor',
          highlights: ['Reduced alert latency by 40%'],
        },
      ],
      activities_awards: [
        {
          id: 'act-5c2-1',
          title: 'UMS Robotics Society',
          category: 'leadership',
          organisation: 'Universiti Malaysia Sabah',
          role: 'Treasurer',
          start_month: '2024-01',
          end_month: '2025-01',
          is_ongoing: false,
          description: 'Managed competition workshop budget.',
          achievement: 'Gold Award 2024',
        },
      ],
      detailed_certifications: [
        {
          id: 'cert-5c2-1',
          name: 'AWS Cloud Practitioner',
          issuer: 'Amazon Web Services',
          issue_month: '2025-10',
          expiry_month: '2028-10',
          credential_id: 'AWS-5C2-001',
          credential_url: 'https://credly.example.invalid/badges/1',
        },
      ],
      other_links: [
        {
          id: 'link-5c2-1',
          label: 'Research Portfolio',
          url: 'https://research.example.invalid/student',
        },
      ],
    },
  });
  assert.equal(createAll.status, 200);

  const reload = await apiRequest(`/api/graduates/${gradId}/extended`, { token });
  assert.equal(reload.status, 200);
  assert.equal(reload.json.extended.additional_education.length, 1);
  assert.equal(reload.json.extended.work_experiences.length, 1);
  assert.equal(reload.json.extended.projects.length, 1);
  assert.equal(reload.json.extended.activities_awards.length, 1);
  assert.equal(reload.json.extended.detailed_certifications.length, 1);
  assert.equal(reload.json.extended.other_links.length, 1);

  // Edit & clear selected arrays while preserving untouched arrays
  const clearLinks = await apiRequest(`/api/graduates/${gradId}/extended`, {
    method: 'PATCH',
    token,
    body: { other_links: [] },
  });
  assert.equal(clearLinks.status, 200);
  assert.deepEqual(clearLinks.json.extended.other_links, []);
  assert.equal(clearLinks.json.extended.work_experiences.length, 1);

  // 160 KB aggregate UTF-8 byte budget enforced on merged saved extended record across sequential PATCHes
  const bigChunkProjects = Array.from({ length: 15 }, (_, i) => ({
    id: `big-p-${i}`,
    title: `Project ${i}`,
    category: 'academic',
    description: '—'.repeat(980), // 2,940 UTF-8 bytes each (~44 KB for descriptions alone)
    highlights: Array.from({ length: 8 }, (_, j) => `H${j}_` + '—'.repeat(200)),
    technologies: Array.from({ length: 15 }, (_, j) => `Tech${j}_` + 'T'.repeat(40)),
  }));
  const bigChunkWork = Array.from({ length: 15 }, (_, i) => ({
    id: `big-w-${i}`,
    organisation: 'O'.repeat(150),
    position: 'P'.repeat(110),
    experience_type: 'full_time',
    location: 'L'.repeat(110),
    start_month: '2024-01',
    end_month: '2024-12',
    is_current: false,
    description: '—'.repeat(980),
    highlights: Array.from({ length: 8 }, (_, j) => `WH${j}_` + '—'.repeat(200)),
  }));
  const bigChunkActivities = Array.from({ length: 15 }, (_, i) => ({
    id: `big-a-${i}`,
    title: 'A'.repeat(150),
    category: 'leadership',
    organisation: 'O'.repeat(150),
    role: 'R'.repeat(90),
    description: '—'.repeat(980),
    achievement: '—'.repeat(200),
  }));

  // First patch (~128 KB) fits under 160 KB; second patch (~120 KB) pushes MERGED saved record well over 160 KB -> rejected (400)
  const pA = await apiRequest(`/api/graduates/${gradId}/extended`, {
    method: 'PATCH',
    token,
    body: { projects: bigChunkProjects },
  });
  assert.equal(pA.status, 200);
  const pB = await apiRequest(`/api/graduates/${gradId}/extended`, {
    method: 'PATCH',
    token,
    body: { work_experiences: bigChunkWork },
  });
  if (pB.status === 200) {
    const pC = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { activities_awards: bigChunkActivities },
    });
    assert.equal(pC.status, 400, 'Merged extended record exceeding 160 KB must be rejected');
  } else {
    assert.equal(pB.status, 400, 'Merged extended record exceeding 160 KB must be rejected');
  }
  clearAllDemoWorkspaces();
});

test('25. Step 5C.2 (26D): Private professional references API, consent attestation timestamps, non-creation on empty read, preservation of photo/resume_preferences, and 23505 conflict retry', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c2_refs_test_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const now = new Date().toISOString();
    const pwHash = hashPassword('RefPass2026!');

    mock.state.tables.users.push(
      {
        id: 'user-ref-owner',
        email: 'ref.owner@example.invalid',
        password_hash: pwHash,
        full_name: 'Ref Owner',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-ref-other',
        email: 'ref.other@example.invalid',
        password_hash: pwHash,
        full_name: 'Ref Other',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-ref-cedec',
        email: 'ref.cedec@ums.edu.my',
        password_hash: pwHash,
        full_name: 'Ref CEDeC',
        role: 'cedec_admin',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-ref-emp',
        email: 'ref.emp@example.invalid',
        password_hash: pwHash,
        full_name: 'Ref Employer',
        role: 'employer',
        company_id: 'comp-ref-1',
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      }
    );

    mock.state.tables.graduate_profiles.push({
      id: 'grad-ref-owner',
      user_id: 'user-ref-owner',
      full_name: 'Ref Owner',
      email: 'ref.owner@example.invalid',
      phone: '',
      institution: 'UMS',
      faculty: 'Engineering',
      qualification_level: 'Bachelor Degree',
      programme: 'CS',
      graduation_year: 2026,
      transcript_status: 'Official Transcript Available',
      technical_skills: [],
      practical_skills: [],
      soft_skills: [],
      fyp_title: '',
      fyp_summary: '',
      fyp_not_applicable: false,
      internship_org: '',
      internship_role: '',
      internship_summary: '',
      internship_not_applicable: false,
      certifications: [],
      employment_status: 'Looking for STEM/TVET Job',
      employment_status_updated_at: now,
      preferred_field: '',
      preferred_location: '',
      availability: '',
      experience_years: '',
      expected_salary_rm: null,
      languages: [],
      portfolio_url: '',
      career_summary: '',
      account_consent: true,
      employer_preview_consent: false,
      completion_score: 50,
      updated_at: now,
    });

    const login = async (email: string) =>
      (
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email, password: 'RefPass2026!' },
        })
      ).json.token as string;

    const ownerToken = await login('ref.owner@example.invalid');
    const otherToken = await login('ref.other@example.invalid');
    const cedecToken = await login('ref.cedec@ums.edu.my');
    const empToken = await login('ref.emp@example.invalid');

    // Wrong owner, CEDeC, and employer rejected (403)
    for (const token of [otherToken, cedecToken, empToken]) {
      assert.equal((await apiRequest('/api/graduates/grad-ref-owner/references', { token })).status, 403);
      assert.equal(
        (
          await apiRequest('/api/graduates/grad-ref-owner/references', {
            method: 'PATCH',
            token,
            body: { professional_references: [] },
          })
        ).status,
        403
      );
    }

    // GET on empty account returns [] and updated_at: null WITHOUT creating a DB row
    const emptyGet = await apiRequest('/api/graduates/grad-ref-owner/references', { token: ownerToken });
    assert.equal(emptyGet.status, 200);
    assert.deepEqual(emptyGet.json, { references: [], updated_at: null });
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);

    // Empty PATCH when no row exists also does NOT create an empty DB row
    const emptyPatch = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: { professional_references: [] },
    });
    assert.equal(emptyPatch.status, 200);
    assert.deepEqual(emptyPatch.json, { references: [], updated_at: null });
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);

    // Invalid consent states rejected: false, missing, string "true", and client-fabricated timestamp
    for (const badRef of [
      {
        id: 'ref-bad-1',
        name: 'Dr. Elena Lim',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: 'elena@example.invalid',
        phone: '088-0000101',
        consent_attested: false,
      },
      {
        id: 'ref-bad-2',
        name: 'Dr. Elena Lim',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: '',
        phone: '',
      },
      {
        id: 'ref-bad-3',
        name: 'Dr. Elena Lim',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: '',
        phone: '',
        consent_attested: 'true',
      },
      {
        id: 'ref-bad-4',
        name: 'Dr. Elena Lim',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: '',
        phone: '',
        consent_attested: true,
        consent_attested_at: '2020-01-01T00:00:00.000Z',
      },
    ]) {
      const bad = await apiRequest('/api/graduates/grad-ref-owner/references', {
        method: 'PATCH',
        token: ownerToken,
        body: { professional_references: [badRef] },
      });
      assert.equal(bad.status, 400);
    }

    // More than 3 references rejected
    const tooMany = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        professional_references: Array.from({ length: 4 }, (_, i) => ({
          id: `ref-max-${i}`,
          name: `Referee ${i}`,
          position: 'Manager',
          organisation: 'Org',
          relationship: 'Supervisor',
          email: '',
          phone: '',
          consent_attested: true,
        })),
      },
    });
    assert.equal(tooMany.status, 400);

    // Simulate concurrent insert 23505 conflict on first save -> must safely retry PATCH and preserve concurrent photo & resume_preferences!
    mock.state.simulatePrivateInsertConflictOnce = true;
    const created = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        professional_references: [
          {
            id: 'ref-1',
            name: 'Dr. Elena Lim',
            position: 'Senior Lecturer',
            organisation: 'Universiti Malaysia Sabah',
            relationship: 'Academic supervisor',
            email: 'elena.lim@example.invalid',
            phone: '088-0000101',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(created.status, 200);
    assert.equal(created.json.references.length, 1);
    const firstAttestedAt = created.json.references[0].consent_attested_at as string;
    assert.ok(firstAttestedAt && !Number.isNaN(Date.parse(firstAttestedAt)));
    // Response MUST NOT expose profile_photo_path, resume_preferences, or user_id
    assert.equal('profile_photo_path' in created.json, false);
    assert.equal('resume_preferences' in created.json, false);
    assert.equal('user_id' in created.json, false);
    // Underlying private row MUST have preserved the concurrently inserted photo path and resume_preferences!
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].profile_photo_path,
      'graduates/grad-ref-owner/concurrent-photo.webp'
    );
    assert.deepEqual(mock.state.tables.graduate_private_profiles[0].resume_preferences, {
      schema_version: 1,
      template_id: 'modern',
    });

    // Resubmitting unchanged entry preserves exact server-generated consent_attested_at
    const unchanged = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        professional_references: [
          {
            ...created.json.references[0],
          },
        ],
      },
    });
    assert.equal(unchanged.status, 200);
    assert.equal(unchanged.json.references[0].consent_attested_at, firstAttestedAt);

    // Material change (new email) while carrying old consent_attested_at MUST be rejected (requires fresh attestation)
    const materialNoReconfirm = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        professional_references: [
          {
            ...created.json.references[0],
            email: 'elena.new@example.invalid',
          },
        ],
      },
    });
    assert.equal(materialNoReconfirm.status, 400);

    // Material change with cleared consent_attested_at and consent_attested: true succeeds with fresh server timestamp
    await new Promise((r) => setTimeout(r, 15));
    const materialReconfirmed = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: {
        professional_references: [
          {
            ...created.json.references[0],
            email: 'elena.new@example.invalid',
            consent_attested: true,
            consent_attested_at: null,
          },
        ],
      },
    });
    assert.equal(materialReconfirmed.status, 200);
    assert.notEqual(materialReconfirmed.json.references[0].consent_attested_at, firstAttestedAt);

    // Removing all references succeeds AND still preserves profile_photo_path & resume_preferences
    const cleared = await apiRequest('/api/graduates/grad-ref-owner/references', {
      method: 'PATCH',
      token: ownerToken,
      body: { professional_references: [] },
    });
    assert.equal(cleared.status, 200);
    assert.deepEqual(cleared.json.references, []);
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].profile_photo_path,
      'graduates/grad-ref-owner/concurrent-photo.webp'
    );
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('26. Step 5C.2 (26E): Zero leakage of all 15 extended fields and private references across employer, CEDeC, referral, CSV, analytics, auth, and inactive endpoints', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c2_privacy_test_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const now = new Date().toISOString();
    const pwHash = hashPassword('PrivacyPass2026!');

    mock.state.tables.users.push(
      {
        id: 'user-priv-grad',
        email: 'priv.grad@example.invalid',
        password_hash: pwHash,
        full_name: 'Sentinel Graduate',
        role: 'graduate',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-priv-cedec',
        email: 'priv.cedec@ums.edu.my',
        password_hash: pwHash,
        full_name: 'CEDeC Officer',
        role: 'cedec_admin',
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      },
      {
        id: 'user-priv-emp',
        email: 'priv.emp@example.invalid',
        password_hash: pwHash,
        full_name: 'Verified HR',
        role: 'employer',
        company_id: 'comp-priv-1',
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: false,
      }
    );

    mock.state.tables.companies.push({
      id: 'comp-priv-1',
      name: 'Verified Sabah Corp',
      industry_sector: 'Manufacturing',
      location: 'Kota Kinabalu',
      contact_person: 'Verified HR',
      contact_email: 'priv.emp@example.invalid',
      contact_phone: '088-0000102',
      verification_status: 'verified',
      background_checked: true,
      loi_reference: 'UMS-LOI-PRIV-01',
      safety_scope_notes: 'Checked',
      reviewed_by: 'CEDeC Officer',
      reviewed_at: now,
      revocation_reason: '',
      created_at: now,
    });

    mock.state.tables.graduate_profiles.push({
      id: 'grad-priv-1',
      user_id: 'user-priv-grad',
      full_name: 'Sentinel Graduate',
      email: 'priv.grad@example.invalid',
      phone: '013-0000109',
      institution: 'UMS',
      faculty: 'Engineering',
      qualification_level: 'Bachelor Degree',
      programme: 'Software Engineering',
      graduation_year: 2026,
      transcript_status: 'Official Transcript Available',
      technical_skills: ['TypeScript'],
      practical_skills: [],
      soft_skills: [],
      fyp_title: 'Clean FYP',
      fyp_summary: 'Clean summary',
      fyp_not_applicable: false,
      internship_org: 'Clean Org',
      internship_role: 'Intern',
      internship_summary: '',
      internship_not_applicable: false,
      certifications: [],
      employment_status: 'Looking for STEM/TVET Job',
      employment_status_updated_at: now,
      preferred_field: 'Software',
      preferred_location: 'Kota Kinabalu',
      availability: 'Immediate',
      experience_years: 'Fresh Graduate (No work experience yet)',
      expected_salary_rm: 3000,
      languages: ['English'],
      portfolio_url: '',
      career_summary: 'Clean career summary.',
      account_consent: true,
      employer_preview_consent: true,
      completion_score: 90,
      updated_at: now,
    });

    const login = async (email: string) =>
      (
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email, password: 'PrivacyPass2026!' },
        })
      ).json.token as string;

    const gradToken = await login('priv.grad@example.invalid');
    const cedecToken = await login('priv.cedec@ums.edu.my');
    const empToken = await login('priv.emp@example.invalid');

    // Populate unique sentinel tokens across ALL 15 extended fields + private references
    const sentinels = [
      'SENTINEL_HEADLINE_5C2',
      'SENTINEL_CURLOC_5C2',
      'SENTINEL_LINKEDIN_5C2',
      'SENTINEL_GITHUB_5C2',
      'SENTINEL_OTHERLINK_5C2',
      'SENTINEL_ADDEDU_5C2',
      'SENTINEL_WORKEXP_5C2',
      'SENTINEL_PROJECT_5C2',
      'SENTINEL_ACTIVITY_5C2',
      'SENTINEL_CERT_5C2',
      'SENTINEL_REFNAME_5C2',
      'sentinel.ref@example.invalid',
      '088-0000999',
    ];

    const extSave = await apiRequest('/api/graduates/grad-priv-1/extended', {
      method: 'PATCH',
      token: gradToken,
      body: {
        academic_stage: 'final_year_student',
        opportunity_preference: 'internship',
        expected_graduation_month: '2026-11',
        cgpa: 3.91,
        cgpa_scale: 4.0,
        headline: 'SENTINEL_HEADLINE_5C2',
        current_location: 'SENTINEL_CURLOC_5C2',
        linkedin_url: 'https://linkedin.com/in/SENTINEL_LINKEDIN_5C2',
        github_url: 'https://github.com/SENTINEL_GITHUB_5C2',
        other_links: [{ id: 'ol-s', label: 'SENTINEL_OTHERLINK_5C2', url: 'https://example.invalid/s' }],
        additional_education: [
          {
            id: 'ed-s',
            institution: 'SENTINEL_ADDEDU_5C2',
            qualification: 'Diploma',
            programme: 'IT',
            start_month: '2020-01',
            end_month: '2023-01',
            is_current: false,
          },
        ],
        work_experiences: [
          {
            id: 'wk-s',
            organisation: 'SENTINEL_WORKEXP_5C2',
            position: 'Intern',
            experience_type: 'internship',
            start_month: '2025-01',
            end_month: '2025-06',
            is_current: false,
          },
        ],
        projects: [{ id: 'pr-s', title: 'SENTINEL_PROJECT_5C2', category: 'academic' }],
        activities_awards: [{ id: 'ac-s', title: 'SENTINEL_ACTIVITY_5C2', category: 'award' }],
        detailed_certifications: [
          {
            id: 'ct-s',
            name: 'SENTINEL_CERT_5C2',
            issuer: 'Issuer',
            issue_month: '2025-01',
          },
        ],
      },
    });
    assert.equal(extSave.status, 200);

    const refSave = await apiRequest('/api/graduates/grad-priv-1/references', {
      method: 'PATCH',
      token: gradToken,
      body: {
        professional_references: [
          {
            id: 'rf-s',
            name: 'SENTINEL_REFNAME_5C2',
            position: 'Professor',
            organisation: 'UMS',
            relationship: 'Lecturer',
            email: 'sentinel.ref@example.invalid',
            phone: '088-0000999',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(refSave.status, 200);

    const assertNoLeak = (label: string, payloadText: string) => {
      for (const s of sentinels) {
        assert.equal(payloadText.includes(s), false, `Sentinel ${s} leaked in ${label}`);
      }
      for (const field of INACTIVE_EXTENDED_PROFILE_FIELDS) {
        assert.equal(
          payloadText.includes(`"${field}"`),
          false,
          `Extended field key "${field}" leaked in ${label}`
        );
      }
      assert.equal(payloadText.includes('professional_references'), false, `professional_references leaked in ${label}`);
    };

    // 1. Employer masked discovery & masked detail (pre-referral)
    const empList = await apiRequest('/api/graduates', { token: empToken });
    assert.equal(empList.status, 200);
    assertNoLeak('employer discovery list', empList.text);

    const empMaskedDetail = await apiRequest('/api/graduates/grad-priv-1', { token: empToken });
    assert.equal(empMaskedDetail.status, 200);
    assertNoLeak('employer masked detail', empMaskedDetail.text);

    // 2. Create referral, then check employer referred detail & referral list
    const refCreate = await apiRequest('/api/referrals', {
      method: 'POST',
      token: cedecToken,
      body: {
        graduate_id: 'grad-priv-1',
        company_id: 'comp-priv-1',
        recommended_position: 'Software Engineer',
      },
    });
    assert.equal(refCreate.status, 201);

    const empReferredDetail = await apiRequest('/api/graduates/grad-priv-1', { token: empToken });
    assert.equal(empReferredDetail.status, 200);
    assertNoLeak('employer referred detail', empReferredDetail.text);

    const empReferrals = await apiRequest('/api/referrals', { token: empToken });
    assert.equal(empReferrals.status, 200);
    assertNoLeak('employer referrals', empReferrals.text);

    // 3. CEDeC list, detail, CSV export, analytics
    const cedecList = await apiRequest('/api/graduates', { token: cedecToken });
    assert.equal(cedecList.status, 200);
    assertNoLeak('cedec list', cedecList.text);

    const cedecDetail = await apiRequest('/api/graduates/grad-priv-1', { token: cedecToken });
    assert.equal(cedecDetail.status, 200);
    assertNoLeak('cedec detail', cedecDetail.text);

    const cedecCsv = await apiRequest('/api/export/csv', { token: cedecToken });
    assert.equal(cedecCsv.status, 200);
    assertNoLeak('cedec CSV export', cedecCsv.text);

    const analytics = await apiRequest('/api/analytics', { token: cedecToken });
    assert.equal(analytics.status, 200);
    assertNoLeak('analytics', analytics.text);

    // 4. Auth /me & /login responses
    const meRes = await apiRequest('/api/auth/me', { token: gradToken });
    assert.equal(meRes.status, 200);
    assertNoLeak('auth /me', meRes.text);

    // 5. Inactive legacy private routes MUST still return 404
    assert.equal((await apiRequest('/api/graduates/grad-priv-1/private', { token: gradToken })).status, 404);
    assert.equal((await apiRequest('/api/private-profile', { token: gradToken })).status, 404);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('27. Step 5C.2 (26F): Demo workspace isolation for extended profile and private references, reset/exit/expiry cleanup, role ownership, and zero PostgREST calls', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_5c2_demo_iso_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const reqsBefore = mock.state.requestLog.length;

    // Visitor A & Visitor B launch fresh Graduate demos
    const visA = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    const visB = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(visA.status, 200);
    assert.equal(visB.status, 200);
    const tokenA = visA.json.token as string;
    const tokenB = visB.json.token as string;
    const gradId = visA.json.profile.id as string;

    // Visitor A saves extended headline + private reference
    const patchExtA = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token: tokenA,
      body: { headline: 'Visitor A Isolated Headline' },
    });
    assert.equal(patchExtA.status, 200);

    const patchRefA = await apiRequest(`/api/graduates/${gradId}/references`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        professional_references: [
          {
            id: 'demo-ref-a',
            name: 'Dr. Visitor A Referee',
            position: 'Lecturer',
            organisation: 'UMS',
            relationship: 'Lecturer',
            email: 'ref.a@example.invalid',
            phone: '088-0000111',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(patchRefA.status, 200);

    // Visitor B MUST NOT see Visitor A's extended headline or private reference
    const getExtB = await apiRequest(`/api/graduates/${gradId}/extended`, { token: tokenB });
    assert.equal(getExtB.status, 200);
    assert.notEqual(getExtB.json.extended.headline, 'Visitor A Isolated Headline');

    const getRefB = await apiRequest(`/api/graduates/${gradId}/references`, { token: tokenB });
    assert.equal(getRefB.status, 200);
    assert.deepEqual(getRefB.json.references, []);

    // Demo CEDeC and Demo Employer inside Visitor A's workspace MUST still be blocked (403) from /extended and /references
    const visACedec = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: tokenA,
      body: { role: 'cedec_admin', fresh: false },
    });
    const visAEmp = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: tokenA,
      body: { role: 'employer', fresh: false },
    });
    for (const roleToken of [visACedec.json.token as string, visAEmp.json.token as string]) {
      assert.equal((await apiRequest(`/api/graduates/${gradId}/extended`, { token: roleToken })).status, 403);
      assert.equal((await apiRequest(`/api/graduates/${gradId}/references`, { token: roleToken })).status, 403);
    }

    // Switch back to Graduate in Workspace A and reset demo -> restores seeded extended profile & clears private references
    const visAGradAgain = await apiRequest('/api/auth/demo', {
      method: 'POST',
      token: visAEmp.json.token as string,
      body: { role: 'graduate', fresh: false },
    });
    const tokenA2 = visAGradAgain.json.token as string;
    const resetRes = await apiRequest('/api/auth/demo/reset', { method: 'POST', token: tokenA2 });
    assert.equal(resetRes.status, 200);

    const extAfterReset = await apiRequest(`/api/graduates/${gradId}/extended`, { token: tokenA2 });
    assert.equal(extAfterReset.status, 200);
    assert.notEqual(extAfterReset.json.extended.headline, 'Visitor A Isolated Headline');
    const refAfterReset = await apiRequest(`/api/graduates/${gradId}/references`, { token: tokenA2 });
    assert.equal(refAfterReset.status, 200);
    assert.deepEqual(refAfterReset.json.references, []);

    // Exit Demo invalidates Visitor A access immediately (401)
    assert.equal((await apiRequest('/api/auth/logout', { method: 'POST', token: tokenA2 })).status, 200);
    assert.equal((await apiRequest(`/api/graduates/${gradId}/extended`, { token: tokenA2 })).status, 401);
    assert.equal((await apiRequest(`/api/graduates/${gradId}/references`, { token: tokenA2 })).status, 401);

    // Zero PostgREST calls occurred throughout demo operations
    assert.equal(mock.state.requestLog.length, reqsBefore);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('28. Step 5C.2 (26G): Bilingual EN & BM profileEditor translation parity and non-empty copy', async () => {
  const { PROFILE_EDITOR_EN, PROFILE_EDITOR_BM } = await import('../shared/profileEditorI18n.ts');
  const enKeys = Object.keys(PROFILE_EDITOR_EN).sort();
  const bmKeys = Object.keys(PROFILE_EDITOR_BM).sort();
  assert.deepEqual(bmKeys, enKeys, 'EN and BM profileEditor translation keys must match 100%');
  for (const key of enKeys) {
    const enVal = (PROFILE_EDITOR_EN as Record<string, unknown>)[key];
    const bmVal = (PROFILE_EDITOR_BM as Record<string, unknown>)[key];
    if (Array.isArray(enVal)) {
      assert.ok(Array.isArray(bmVal) && bmVal.length === enVal.length, `Array length mismatch for ${key}`);
    } else {
      assert.ok(typeof enVal === 'string' && enVal.trim().length > 0, `Empty EN string for ${key}`);
      assert.ok(typeof bmVal === 'string' && bmVal.trim().length > 0, `Empty BM string for ${key}`);
    }
  }
});

test('29. Step 5C.3 (VAL-5C-001 & VAL-5C-002): Strict CGPA JSON validation rejects coerced/malformed payloads with zero DB mutation and returns exact structured field paths', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();

  try {
    const demo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demo.status, 200);
    const token = demo.json.token as string;
    const gradId = demo.json.profile.id as string;

    // 1. Seed a known valid CGPA pair first (3.75 / 4.00)
    const validSave = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { cgpa: 3.75, cgpa_scale: 4 },
    });
    assert.equal(validSave.status, 200);
    assert.equal(validSave.json.extended.cgpa, 3.75);
    assert.equal(validSave.json.extended.cgpa_scale, 4);

    // 2. Every malformed/coerced CGPA payload MUST return 400 + exact field + ZERO DB mutation
    const badCgpaPayloads: Array<{ label: string; body: Record<string, unknown>; expectedField: string }> = [
      { label: 'empty array cgpa', body: { cgpa: [], cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'single-element array cgpa', body: { cgpa: [3.5], cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'object cgpa', body: { cgpa: {}, cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'boolean cgpa', body: { cgpa: true, cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'whitespace string cgpa', body: { cgpa: '   ', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'hex string cgpa', body: { cgpa: '0x3', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'binary string cgpa', body: { cgpa: '0b11', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'octal string cgpa', body: { cgpa: '0o3', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'scientific string cgpa', body: { cgpa: '1e1', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'numeric string cgpa rejected on strict JSON API', body: { cgpa: '3.65', cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'more than 2 decimals cgpa', body: { cgpa: 3.655, cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'cgpa exceeding scale', body: { cgpa: 4.2, cgpa_scale: 4 }, expectedField: 'cgpa' },
      { label: 'partial cgpa_scale array', body: { cgpa_scale: [] }, expectedField: 'cgpa_scale' },
      { label: 'partial cgpa_scale numeric string', body: { cgpa_scale: '4.0' }, expectedField: 'cgpa_scale' },
      { label: 'single-member malformed cgpa with null scale', body: { cgpa: [], cgpa_scale: null }, expectedField: 'cgpa' },
    ];

    for (const tc of badCgpaPayloads) {
      const res = await apiRequest(`/api/graduates/${gradId}/extended`, {
        method: 'PATCH',
        token,
        body: tc.body,
      });
      assert.equal(res.status, 400, `Expected 400 for ${tc.label}, got ${res.status}`);
      assert.equal(
        res.json.field,
        tc.expectedField,
        `Expected field=${tc.expectedField} for ${tc.label}, got ${String(res.json.field)}`
      );
    }

    // Verify ZERO mutation occurred after all rejected requests
    const afterBad = await apiRequest(`/api/graduates/${gradId}/extended`, { token });
    assert.equal(afterBad.status, 200);
    assert.equal(afterBad.json.extended.cgpa, 3.75);
    assert.equal(afterBad.json.extended.cgpa_scale, 4);

    // 3. Valid zero CGPA (0 / 4.00) and explicit clearing (null / null) succeed
    const zeroCgpa = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { cgpa: 0, cgpa_scale: 4 },
    });
    assert.equal(zeroCgpa.status, 200);
    assert.equal(zeroCgpa.json.extended.cgpa, 0);
    assert.equal(zeroCgpa.json.extended.cgpa_scale, 4);

    const clearCgpa = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { cgpa: null, cgpa_scale: null },
    });
    assert.equal(clearCgpa.status, 200);
    assert.equal(clearCgpa.json.extended.cgpa, null);
    assert.equal(clearCgpa.json.extended.cgpa_scale, null);

    // 4. Structured entry validation returns exact indexed `field` paths (VAL-5C-002)
    const badAddEdu = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: {
        additional_education: [
          {
            id: 'edu-bad-cgpa',
            institution: 'Politeknik Kota Kinabalu',
            qualification: 'Diploma',
            programme: 'IT',
            start_month: '2021-01',
            end_month: '2023-06',
            is_current: false,
            cgpa: '0x3',
            cgpa_scale: 4,
          },
        ],
      },
    });
    assert.equal(badAddEdu.status, 400);
    assert.equal(badAddEdu.json.field, 'additional_education[0].cgpa');

    const badWorkDate = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: {
        work_experiences: [
          {
            id: 'w-bad-1',
            organisation: 'Sabah Energy Lab',
            position: 'Intern',
            experience_type: 'internship',
            start_month: '2025-08',
            end_month: '2025-01',
            is_current: false,
          },
        ],
      },
    });
    assert.equal(badWorkDate.status, 400);
    assert.equal(badWorkDate.json.field, 'work_experiences[0].end_month');

    const badProjectUrl = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: {
        projects: [
          {
            id: 'p-bad-1',
            title: 'Telemetry App',
            category: 'academic',
            url: 'javascript:alert(1)',
          },
        ],
      },
    });
    assert.equal(badProjectUrl.status, 400);
    assert.equal(badProjectUrl.json.field, 'projects[0].url');

    const badRefConsent = await apiRequest(`/api/graduates/${gradId}/references`, {
      method: 'PATCH',
      token,
      body: {
        professional_references: [
          {
            id: 'ref-bad-1',
            name: 'Dr. Test Referee',
            position: 'Lecturer',
            organisation: 'UMS',
            relationship: 'Supervisor',
            email: 'ref.test@example.invalid',
            phone: '088-0000101',
            consent_attested: false,
          },
        ],
      },
    });
    assert.equal(badRefConsent.status, 400);
    assert.equal(badRefConsent.json.field, 'professional_references[0].consent_attested');
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('30. Step 5C.3 (QA-5C-002): Reconciled contract invariants for array limits, consent field names, and exact API response envelopes', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const { STRUCTURED_ARRAY_LIMITS } = await import('../shared/profileContracts.ts');

  // Exact array limits from profileContracts.ts
  assert.deepEqual(STRUCTURED_ARRAY_LIMITS, {
    other_links: 3,
    additional_education: 5,
    work_experiences: 15,
    projects: 15,
    activities_awards: 15,
    detailed_certifications: 15,
    professional_references: 3,
  });

  try {
    const demo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demo.status, 200);
    const token = demo.json.token as string;
    const gradId = demo.json.profile.id as string;

    // Exact extended response envelope: { extended }
    const getExt = await apiRequest(`/api/graduates/${gradId}/extended`, { token });
    assert.equal(getExt.status, 200);
    assert.deepEqual(Object.keys(getExt.json), ['extended']);

    const patchExt = await apiRequest(`/api/graduates/${gradId}/extended`, {
      method: 'PATCH',
      token,
      body: { headline: 'QA-5C-002 Contract Check' },
    });
    assert.equal(patchExt.status, 200);
    assert.deepEqual(Object.keys(patchExt.json), ['extended']);

    // Exact references response envelope: { references, updated_at } with consent_attested & server-stamped consent_attested_at
    const forgedRef = await apiRequest(`/api/graduates/${gradId}/references`, {
      method: 'PATCH',
      token,
      body: {
        professional_references: [
          {
            id: 'ref-contract-forged',
            name: 'Dr. Contract Referee',
            position: 'Lecturer',
            organisation: 'UMS',
            relationship: 'Supervisor',
            email: 'contract.ref@example.invalid',
            phone: '088-0000102',
            consent_attested: true,
            consent_attested_at: '1999-01-01T00:00:00.000Z',
          },
        ],
      },
    });
    assert.equal(forgedRef.status, 400);
    assert.equal(forgedRef.json.field, 'professional_references[0].consent_attested_at');

    const patchRef = await apiRequest(`/api/graduates/${gradId}/references`, {
      method: 'PATCH',
      token,
      body: {
        professional_references: [
          {
            id: 'ref-contract-1',
            name: 'Dr. Contract Referee',
            position: 'Lecturer',
            organisation: 'UMS',
            relationship: 'Supervisor',
            email: 'contract.ref@example.invalid',
            phone: '088-0000102',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(patchRef.status, 200);
    assert.deepEqual(Object.keys(patchRef.json).sort(), ['references', 'updated_at']);
    assert.equal(patchRef.json.references[0].consent_attested, true);
    assert.equal(typeof patchRef.json.references[0].consent_attested_at, 'string');
    assert.ok(patchRef.json.references[0].consent_attested_at.length > 0);

    const getRef = await apiRequest(`/api/graduates/${gradId}/references`, { token });
    assert.equal(getRef.status, 200);
    assert.deepEqual(Object.keys(getRef.json).sort(), ['references', 'updated_at']);
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('31. Step 5E (Categories C & D): Owner-only /resume-preferences API, mocked PostgREST persistence, 23505 retry, future-version 409 guard, and zero privacy leakage', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_step5e_prefs_test_key_12345';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  const { createCanonicalDefaultPreferences } = await import('../shared/resumeTemplateDefaults.ts');

  try {
    // Provision admin, employer, and two graduates
    await provisionInitialAdmin({
      email: 'cedec.step5e@ums.edu.my',
      full_name: 'Dr. Step5E Officer',
      password: 'AdminPassword2026!',
    });
    const adminLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'cedec.step5e@ums.edu.my', password: 'AdminPassword2026!' },
    });
    const adminToken = adminLogin.json.token as string;

    const empProv = await provisionEmployerAccount({
      email: 'hr.step5e@example.my',
      full_name: 'HR Step5E',
      password: 'EmployerPass2026!',
      new_company: {
        name: 'Sabah Verified Tech Sdn Bhd',
        industry_sector: 'Engineering',
        location: 'Kota Kinabalu',
        contact_person: 'HR Step5E',
        contact_email: 'hr.step5e@example.my',
      },
    });
    await apiRequest(`/api/companies/${empProv.company.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        action: 'approve',
        background_checked: true,
        loi_reference: 'UMS-CEDeC-LOI-2026-550',
        reviewed_by: 'Dr. Step5E Officer',
      },
    });
    const empLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'hr.step5e@example.my', password: 'EmployerPass2026!' },
    });
    const empToken = empLogin.json.token as string;

    const regA = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Aisyah Owner 5E',
        email: 'aisyah.5e@example.my',
        password: 'Password123!',
        institution: 'Universiti Malaysia Sabah (UMS)',
        programme: 'Software Engineering',
        graduation_year: 2026,
        employer_preview_consent: true,
        account_consent: true,
      },
    });
    assert.equal(regA.status, 201);
    const tokenA = regA.json.token as string;
    const gradAId = regA.json.profile.id as string;

    const regB = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Badrul Other 5E',
        email: 'badrul.5e@example.my',
        password: 'Password123!',
        account_consent: true,
      },
    });
    assert.equal(regB.status, 201);
    const tokenB = regB.json.token as string;

    // 1. GET before any private row exists returns defaults, Cache-Control: no-store, and creates ZERO rows
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);
    const getInitial = await apiRequest(`/api/graduates/${gradAId}/resume-preferences?lang=bm`, {
      token: tokenA,
    });
    assert.equal(getInitial.status, 200);
    assert.equal(getInitial.headers.get('cache-control'), 'no-store');
    assert.equal(getInitial.json.status, 'default');
    assert.equal(getInitial.json.preferences.language, 'bm');
    assert.equal(getInitial.json.preferences.show_photo, false);
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);
    assert.deepEqual(
      Object.keys(getInitial.json).sort(),
      ['preferences', 'status', 'stored_schema_version', 'updated_at']
    );

    // 2. Access control: unauthenticated (401), other graduate (403), employer (403), CEDeC admin (403)
    const validCustom = {
      ...createCanonicalDefaultPreferences('modern', 'bm'),
      page_size: 'Letter',
      spacing: 'compact',
      show_sahara_branding: true,
      reference_display_mode: 'hidden',
    };
    assert.equal(
      (await apiRequest(`/api/graduates/${gradAId}/resume-preferences`)).status,
      401
    );
    assert.equal(
      (await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, { token: tokenB })).status,
      403
    );
    assert.equal(
      (await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, { token: empToken })).status,
      403
    );
    assert.equal(
      (await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, { token: adminToken }))
        .status,
      403
    );
    for (const forbiddenToken of [tokenB, empToken, adminToken]) {
      const deniedPatch = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
        method: 'PATCH',
        token: forbiddenToken,
        body: { preferences: validCustom },
      });
      assert.equal(deniedPatch.status, 403);
    }
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);

    // 3. Inactive /private and /private-profile routes MUST remain 404
    assert.equal(
      (await apiRequest(`/api/graduates/${gradAId}/private`, { token: tokenA })).status,
      404
    );
    assert.equal(
      (await apiRequest('/api/private-profile', { token: tokenA })).status,
      404
    );

    // 4. Reject invalid payloads with 400 / 413 and ZERO DB mutation
    const invalidBodies = [
      {},
      { preferences: null },
      { preferences: {} },
      { preferences: { ...validCustom, show_photo: true } },
      { preferences: { ...validCustom, schema_version: 2 } },
      { preferences: { ...validCustom, custom_css: 'body{}' } },
      { preferences: validCustom, profile_photo_path: 'graduates/x/y.jpg' },
      { preferences: validCustom, professional_references: [] },
      {
        preferences: {
          ...createCanonicalDefaultPreferences('ats_friendly', 'en'),
          layout: 'two_column',
        },
      },
      {
        preferences: {
          ...createCanonicalDefaultPreferences('ats_friendly', 'en'),
          color_theme: 'forest_emerald',
        },
      },
      {
        preferences: {
          ...createCanonicalDefaultPreferences('ats_friendly', 'en'),
          show_sahara_branding: true,
        },
      },
    ];
    for (const badBody of invalidBodies) {
      const res = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
        method: 'PATCH',
        token: tokenA,
        body: badBody,
      });
      assert.equal(res.status, 400, `Expected 400 for invalid body: ${JSON.stringify(badBody)}`);
    }
    // >32 KB payload rejected with 413
    const hugeBody = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: validCustom, padding: 'x'.repeat(35000) },
    });
    assert.equal(hugeBody.status, 413);
    assert.equal(mock.state.tables.graduate_private_profiles.length, 0);

    // 5. Concurrent first-save 23505 insert conflict where another writer already saved v1 preferences
    // must NOT silently overwrite — returns 409 concurrent_update; reloading and saving with expected_updated_at succeeds
    mock.state.simulatePrivateInsertConflictOnce = true;
    const conflictedFirstSave = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: validCustom, expected_updated_at: null },
    });
    assert.equal(conflictedFirstSave.status, 409);
    assert.equal(conflictedFirstSave.json.code, 'concurrent_update');
    assert.equal(mock.state.tables.graduate_private_profiles.length, 1);

    const reloadAfterConflict = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(reloadAfterConflict.status, 200);
    const firstSave = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        preferences: validCustom,
        expected_updated_at: reloadAfterConflict.json.updated_at,
      },
    });
    assert.equal(firstSave.status, 200);
    assert.equal(firstSave.headers.get('cache-control'), 'no-store');
    assert.equal(firstSave.json.status, 'saved');
    assert.equal(firstSave.json.preferences.template_id, 'modern');
    assert.equal(firstSave.json.preferences.page_size, 'Letter');
    assert.equal(mock.state.tables.graduate_private_profiles.length, 1);

    // 6. Sibling column preservation: seed profile_photo_path + save references -> preferences untouched; save preferences -> photo & references untouched
    mock.state.tables.graduate_private_profiles[0].profile_photo_path =
      'graduates/grad-a/SECRET_PHOTO_SENTINEL.webp';
    const saveRefs = await apiRequest(`/api/graduates/${gradAId}/references`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        professional_references: [
          {
            id: 'ref-5e-1',
            name: 'REFEREE_SENTINEL_PROF_TAN',
            position: 'Professor',
            organisation: 'UMS',
            relationship: 'Supervisor',
            email: 'ref.sentinel@example.invalid',
            phone: '088-0000199',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(saveRefs.status, 200);

    // Preferences still preserved after saving references
    const afterRefSave = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(afterRefSave.status, 200);
    assert.equal(afterRefSave.json.preferences.template_id, 'modern');
    assert.equal(afterRefSave.json.preferences.page_size, 'Letter');
    assert.equal('profile_photo_path' in afterRefSave.json, false);
    assert.equal('professional_references' in afterRefSave.json, false);

    // Update preferences -> references and profile_photo_path remain intact
    const secondPrefs = {
      ...createCanonicalDefaultPreferences('executive', 'en'),
      color_theme: 'burgundy_ink',
      spacing: 'relaxed',
    };
    const secondSave = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: secondPrefs, expected_updated_at: afterRefSave.json.updated_at },
    });
    assert.equal(secondSave.status, 200);
    assert.equal(secondSave.json.preferences.template_id, 'executive');
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].profile_photo_path,
      'graduates/grad-a/SECRET_PHOTO_SENTINEL.webp'
    );
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].professional_references[0].name,
      'REFEREE_SENTINEL_PROF_TAN'
    );

    // 7. Sentinel leakage audit across employer discovery, employer referrals, CEDeC directory/detail, CSV export, analytics, and /api/auth/me
    await apiRequest(`/api/referrals`, {
      method: 'POST',
      token: adminToken,
      body: {
        graduate_id: gradAId,
        company_id: empProv.company.id,
        recommended_position: 'Software Engineer',
      },
    });
    const leakChecks = [
      await apiRequest('/api/graduates', { token: empToken }),
      await apiRequest('/api/referrals', { token: empToken }),
      await apiRequest('/api/graduates', { token: adminToken }),
      await apiRequest(`/api/graduates/${gradAId}`, { token: adminToken }),
      await apiRequest('/api/export/csv', { token: adminToken }),
      await apiRequest('/api/analytics', { token: adminToken }),
      await apiRequest('/api/auth/me', { token: tokenA }),
    ];
    for (const resp of leakChecks) {
      assert.equal(resp.status, 200);
      for (const sentinel of [
        'REFEREE_SENTINEL_PROF_TAN',
        'ref.sentinel@example.invalid',
        'SECRET_PHOTO_SENTINEL',
        'burgundy_ink',
        'resume_preferences',
        'professional_references',
        'profile_photo_path',
      ]) {
        assert.equal(
          resp.text.includes(sentinel),
          false,
          `Private sentinel "${sentinel}" leaked in API response`
        );
      }
    }

    // 8. Future schema version stored in DB: GET returns status='future_version' without mutating DB; PATCH returns 409 without overwriting DB!
    mock.state.tables.graduate_private_profiles[0].resume_preferences = {
      schema_version: 2,
      template_id: 'stem_technical',
      future_v2_layout_hint: 'keep_me_intact',
    };
    const getFuture = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(getFuture.status, 200);
    assert.equal(getFuture.json.status, 'future_version');
    assert.equal(getFuture.json.stored_schema_version, 2);
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.future_v2_layout_hint,
      'keep_me_intact'
    );

    const overwriteFuture = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: secondPrefs, expected_updated_at: getFuture.json.updated_at },
    });
    assert.equal(overwriteFuture.status, 409);
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.future_v2_layout_hint,
      'keep_me_intact'
    );
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('32. Step 5E (Category I): Demo workspace resume preferences persistence, Reset Demo restoration, Exit invalidation, and cross-visitor isolation', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const { createCanonicalDefaultPreferences } = await import('../shared/resumeTemplateDefaults.ts');

  try {
    const visitorA = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(visitorA.status, 200);
    const tokenA = visitorA.json.token as string;
    const gradId = visitorA.json.profile.id as string;

    const visitorB = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(visitorB.status, 200);
    const tokenB = visitorB.json.token as string;

    // Visitor A starts with canonical default preferences
    const initialA = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(initialA.status, 200);
    assert.equal(initialA.json.status, 'default');

    // Visitor A saves custom preferences
    const customA = {
      ...createCanonicalDefaultPreferences('creative', 'bm'),
      color_theme: 'royal_blue',
      font_preset: 'ibm_plex',
      page_size: 'Letter',
      spacing: 'relaxed',
      show_sahara_branding: true,
    };
    const savedA = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: customA, expected_updated_at: initialA.json.updated_at },
    });
    assert.equal(savedA.status, 200);
    assert.equal(savedA.json.status, 'saved');
    assert.equal(savedA.json.preferences.template_id, 'creative');

    // Visitor B remains completely isolated at defaults
    const checkB = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token: tokenB,
    });
    assert.equal(checkB.status, 200);
    assert.equal(checkB.json.status, 'default');
    assert.equal(checkB.json.preferences.template_id, 'ats_friendly');

    // Demo Reset restores Visitor A's preferences back to default
    const resetA = await apiRequest('/api/auth/demo/reset', {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(resetA.status, 200);
    const afterResetA = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(afterResetA.status, 200);
    assert.equal(afterResetA.json.status, 'default');

    // Exit Demo invalidates Visitor A's session immediately
    const logoutA = await apiRequest('/api/auth/logout', {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(logoutA.status, 200);
    const expiredA = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(expiredA.status, 401);

    // Visitor B remains unaffected
    const stillOkB = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token: tokenB,
    });
    assert.equal(stillOkB.status, 200);
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('33. Step 5E.1 (SEC-5E-002 & DATA-5E-002): Minimal preference DB projections, optimistic concurrency 409 conflict_concurrent, and TOCTOU / 23505 future-version protection', async () => {
  const mock = await startMockPostgrestServer();
  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_5e1_key';
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  clearAllDemoWorkspaces();
  resetAllRateLimits();

  const { createCanonicalDefaultPreferences } = await import('../shared/resumeTemplateDefaults.ts');
  const { GRADUATE_RESUME_PREFERENCES_COLUMNS } = await import('./db.ts');

  try {
    // Register Graduate A (main concurrency + projection subject)
    const regA = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Aiman Concurrency 5E1',
        email: 'aiman.5e1@example.my',
        password: 'Password123!',
        account_consent: true,
      },
    });
    assert.equal(regA.status, 201);
    const tokenA = regA.json.token as string;
    const gradAId = regA.json.profile.id as string;
    const userAId = regA.json.user.id as string;

    // 1. SEC-5E-002: Verify minimal PostgREST projection on GET, initial POST, and conditional PATCH
    mock.state.requestLog.length = 0;

    const get0 = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(get0.status, 200);
    assert.equal(get0.json.status, 'default');
    assert.equal(get0.json.updated_at, null);
    assert.equal('user_id' in get0.json, false);
    assert.equal('professional_references' in get0.json, false);
    assert.equal('profile_photo_path' in get0.json, false);

    const designA = {
      ...createCanonicalDefaultPreferences('modern', 'en'),
      color_theme: 'forest_emerald',
      page_size: 'Letter',
    };
    const saveA1 = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designA, expected_updated_at: null },
    });
    assert.equal(saveA1.status, 200);
    assert.equal(saveA1.json.status, 'saved');
    assert.ok(typeof saveA1.json.updated_at === 'string');
    const ts1 = saveA1.json.updated_at as string;

    // Seed sibling private columns to verify preference endpoints never retrieve or disturb them
    mock.state.tables.graduate_private_profiles[0].profile_photo_path =
      'graduates/grad-a/SEC_5E_002_PHOTO.webp';
    mock.state.tables.graduate_private_profiles[0].professional_references = [
      {
        id: 'ref-sec-5e2',
        name: 'SECRET_REFEREE_5E2',
        position: 'Director',
        organisation: 'UMS',
        relationship: 'Mentor',
        email: 'secret.ref5e2@example.invalid',
        phone: '088-0000222',
        consent_attested: true,
      },
    ];

    const designA2 = {
      ...createCanonicalDefaultPreferences('classic', 'bm'),
      spacing: 'compact',
    };
    const saveA2 = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designA2, expected_updated_at: ts1 },
    });
    assert.equal(saveA2.status, 200);
    assert.equal(saveA2.json.preferences.template_id, 'classic');
    assert.equal(saveA2.json.preferences.color_theme, 'classic_slate');
    const ts2 = saveA2.json.updated_at as string;
    assert.notEqual(ts2, ts1);

    // Inspect EVERY PostgREST query against graduate_private_profiles during those calls
    const privateLogs = mock.state.requestLog.filter(
      (entry) => entry.path === 'graduate_private_profiles'
    );
    assert.ok(privateLogs.length >= 4, 'Expected GET, POST, and conditional PATCH queries');
    for (const entry of privateLogs) {
      const qs = new URLSearchParams(entry.search);
      assert.equal(
        qs.get('select'),
        GRADUATE_RESUME_PREFERENCES_COLUMNS,
        `Unexpected select projection on ${entry.method} ${entry.search}`
      );
      assert.equal(entry.search.includes('professional_references'), false);
      assert.equal(entry.search.includes('profile_photo_path'), false);
      if (entry.method === 'GET' || entry.method === 'PATCH') {
        assert.equal(qs.get('graduate_id'), `eq.${gradAId}`);
        assert.equal(qs.get('user_id'), `eq.${userAId}`);
      }
      if (entry.method === 'PATCH') {
        assert.equal(qs.get('updated_at'), `eq.${ts1}`);
      }
    }
    // Sibling columns remain completely preserved
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].profile_photo_path,
      'graduates/grad-a/SEC_5E_002_PHOTO.webp'
    );
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].professional_references[0].name,
      'SECRET_REFEREE_5E2'
    );

    // 2. DATA-5E-002 (8C): Concurrent Session B stale save returns 409 concurrent_update (NOT future_version) and preserves Session A's data
    const designB = {
      ...createCanonicalDefaultPreferences('creative', 'en'),
      color_theme: 'royal_blue',
    };
    const staleSaveB = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designB, expected_updated_at: ts1 },
    });
    assert.equal(staleSaveB.status, 409);
    assert.equal(staleSaveB.json.code, 'concurrent_update');
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.template_id,
      'classic'
    );

    // Malformed expected_updated_at rejected with 400
    const badExpected = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designB, expected_updated_at: 'not-a-valid-date' },
    });
    assert.equal(badExpected.status, 400);
    assert.equal(badExpected.json.field, 'expected_updated_at');

    // Reloading latest ts2 allows Session B to save cleanly
    const getLatestB = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(getLatestB.status, 200);
    assert.equal(getLatestB.json.updated_at, ts2);
    const saveBAfterReload = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designB, expected_updated_at: ts2 },
    });
    assert.equal(saveBAfterReload.status, 200);
    assert.equal(saveBAfterReload.json.preferences.template_id, 'creative');
    const ts3 = saveBAfterReload.json.updated_at as string;

    // Intervening /references update advances shared row updated_at -> stale preference save conservatively returns 409 concurrent_update
    const refSave = await apiRequest(`/api/graduates/${gradAId}/references`, {
      method: 'PATCH',
      token: tokenA,
      body: {
        professional_references: [
          {
            id: 'ref-sec-5e2',
            name: 'SECRET_REFEREE_5E2_UPDATED',
            position: 'Director',
            organisation: 'UMS',
            relationship: 'Mentor',
            email: 'secret.ref5e2@example.invalid',
            phone: '088-0000222',
            consent_attested: true,
          },
        ],
      },
    });
    assert.equal(refSave.status, 200);
    const staleAfterRefs = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designA, expected_updated_at: ts3 },
    });
    assert.equal(staleAfterRefs.status, 409);
    assert.equal(staleAfterRefs.json.code, 'concurrent_update');
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.template_id,
      'creative'
    );

    // 3. DATA-5E-002 (8D Case 1): Future-version upgrade racing BETWEEN GET and conditional PATCH!
    const getBeforeRace = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      token: tokenA,
    });
    assert.equal(getBeforeRace.status, 200);
    const tsBeforeRace = getBeforeRace.json.updated_at as string;

    mock.state.onBeforePrivatePatch = (rows) => {
      const target = rows.find((r) => r.graduate_id === gradAId);
      if (target) {
        target.resume_preferences = {
          schema_version: 2,
          template_id: 'stem_technical',
          future_toctou_sentinel: 'intact_v2_record',
        };
        target.updated_at = '2026-12-31T23:59:59.000Z';
      }
    };

    const racedSave = await apiRequest(`/api/graduates/${gradAId}/resume-preferences`, {
      method: 'PATCH',
      token: tokenA,
      body: { preferences: designA, expected_updated_at: tsBeforeRace },
    });
    assert.equal(racedSave.status, 409);
    assert.equal(racedSave.json.code, 'future_version');
    assert.equal(racedSave.json.field, 'resume_preferences.schema_version');
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.schema_version,
      2
    );
    assert.equal(
      mock.state.tables.graduate_private_profiles[0].resume_preferences.future_toctou_sentinel,
      'intact_v2_record'
    );

    // 4. DATA-5E-002 (8D Case 2) + QA-5H-005: Concurrent 23505 insert containing schema_version: 2
    // with explicit expected_updated_at: null returns 409 future_version; omitting expected_updated_at
    // is rejected up-front with 400 so callers cannot bypass concurrency baselines.
    {
      const regFresh = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: 'Fresh Race WithExpected',
          email: 'fresh.race.a@example.my',
          password: 'Password123!',
          account_consent: true,
        },
      });
      assert.equal(regFresh.status, 201);
      const freshToken = regFresh.json.token as string;
      const freshGradId = regFresh.json.profile.id as string;

      // Omitting expected_updated_at fails closed with 400 and zero DB insert
      const missingBaseline = await apiRequest(`/api/graduates/${freshGradId}/resume-preferences`, {
        method: 'PATCH',
        token: freshToken,
        body: { preferences: designA },
      });
      assert.equal(missingBaseline.status, 400);
      assert.equal(missingBaseline.json.field, 'expected_updated_at');

      mock.state.simulatePrivateInsertConflictFutureVersionOnce = true;
      const raced23505 = await apiRequest(`/api/graduates/${freshGradId}/resume-preferences`, {
        method: 'PATCH',
        token: freshToken,
        body: { preferences: designA, expected_updated_at: null },
      });
      assert.equal(raced23505.status, 409);
      assert.equal(raced23505.json.code, 'future_version');
      assert.equal(raced23505.json.field, 'resume_preferences.schema_version');
      const storedRow = mock.state.tables.graduate_private_profiles.find(
        (r) => r.graduate_id === freshGradId
      );
      assert.ok(storedRow);
      assert.equal(storedRow.resume_preferences.schema_version, 2);
      assert.equal(storedRow.resume_preferences.concurrent_v2_sentinel, 'preserve_on_23505');
    }
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('34. Step 5E.1 (DATA-5E-002): Demo workspace optimistic concurrency conflict detection and safe reload parity', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const { createCanonicalDefaultPreferences } = await import('../shared/resumeTemplateDefaults.ts');

  try {
    const demo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demo.status, 200);
    const token = demo.json.token as string;
    const gradId = demo.json.profile.id as string;

    // Tab A and Tab B both load initial baseline (no private row -> updated_at = null)
    const tabAInit = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, { token });
    const tabBInit = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, { token });
    assert.equal(tabAInit.status, 200);
    assert.equal(tabBInit.status, 200);
    const initialUpdatedAt = tabAInit.json.updated_at as string | null;

    // Tab A saves first
    const designA = {
      ...createCanonicalDefaultPreferences('executive', 'en'),
      color_theme: 'burgundy_ink',
    };
    const tabASave = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token,
      body: { preferences: designA, expected_updated_at: initialUpdatedAt },
    });
    assert.equal(tabASave.status, 200);
    const ts1 = tabASave.json.updated_at as string;
    assert.ok(typeof ts1 === 'string');

    // Tab B saves with stale baseline -> 409 concurrent_update; Tab A's design stays intact
    const designB = {
      ...createCanonicalDefaultPreferences('stem_technical', 'bm'),
      color_theme: 'royal_blue',
    };
    const tabBStale = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token,
      body: { preferences: designB, expected_updated_at: initialUpdatedAt },
    });
    assert.equal(tabBStale.status, 409);
    assert.equal(tabBStale.json.code, 'concurrent_update');

    const verifyAfterStale = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      token,
    });
    assert.equal(verifyAfterStale.status, 200);
    assert.equal(verifyAfterStale.json.preferences.template_id, 'executive');
    assert.equal(verifyAfterStale.json.updated_at, ts1);

    // Tab B reloads ts1 and saves cleanly
    const tabBSaveAfterReload = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token,
      body: { preferences: designB, expected_updated_at: ts1 },
    });
    assert.equal(tabBSaveAfterReload.status, 200);
    assert.equal(tabBSaveAfterReload.json.preferences.template_id, 'stem_technical');
    assert.notEqual(tabBSaveAfterReload.json.updated_at, ts1);
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('35. Step 5H (QA-5H-005 & QA-5H-007): Mandatory concurrency baseline enforcement (400 on missing/malformed) and demo fixture academic consistency', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();
  const { createCanonicalDefaultPreferences } = await import('../shared/resumeTemplateDefaults.ts');
  const { createDemoSeedStore } = await import('./seedData.ts');

  try {
    // 1. QA-5H-007: Verify Aisyah Binti Rahman and all seeded demo graduates are internally consistent
    const demoState = createDemoSeedStore();
    const aisyahCore = demoState.graduates.find((g) => g.id === 'grad-aisyah');
    const aisyahExt = demoState.extendedProfiles['grad-aisyah'];
    assert.ok(aisyahCore, 'grad-aisyah core profile must exist');
    assert.ok(aisyahExt, 'grad-aisyah extended profile must exist');
    assert.equal(aisyahExt.academic_stage, 'fresh_graduate');
    assert.equal(aisyahExt.expected_graduation_month, null);
    assert.equal(/final[- ]year|student/i.test(aisyahExt.headline), false);
    assert.equal(/graduate/i.test(aisyahExt.headline), true);
    assert.equal(aisyahExt.github_url, aisyahCore.portfolio_url);

    for (const grad of demoState.graduates) {
      const ext = demoState.extendedProfiles[grad.id];
      if (!ext) continue;
      if (ext.academic_stage === 'fresh_graduate' || ext.academic_stage === 'experienced_alumni') {
        assert.equal(
          ext.expected_graduation_month,
          null,
          `${grad.id} is a completed graduate and must not have a stale expected_graduation_month`
        );
      }
    }

    // 2. QA-5H-005: Direct API callers omitting or passing malformed expected_updated_at are rejected with 400
    const demo = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'graduate', fresh: true },
    });
    assert.equal(demo.status, 200);
    const token = demo.json.token as string;
    const gradId = demo.json.profile.id as string;
    const validPrefs = createCanonicalDefaultPreferences('modern', 'en');

    const invalidBaselines: Array<Record<string, unknown>> = [
      { preferences: validPrefs },
      { preferences: validPrefs, expected_updated_at: '' },
      { preferences: validPrefs, expected_updated_at: '   ' },
      { preferences: validPrefs, expected_updated_at: 'invalid-date-value' },
      { preferences: validPrefs, expected_updated_at: 1234567890 },
      { preferences: validPrefs, expected_updated_at: true },
      { preferences: validPrefs, expected_updated_at: '2026-12-01T00:00:00.000Z\n' },
    ];
    for (const payload of invalidBaselines) {
      const res = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
        method: 'PATCH',
        token,
        body: payload,
      });
      assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
      assert.equal(res.json.field, 'expected_updated_at');
    }

    // Explicit null succeeds when server confirmed no existing private record
    const firstSave = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token,
      body: { preferences: validPrefs, expected_updated_at: null },
    });
    assert.equal(firstSave.status, 200);
    assert.ok(typeof firstSave.json.updated_at === 'string');

    // Reusing null after record exists returns 409 concurrent_update (never silently overwrites)
    const staleNullSave = await apiRequest(`/api/graduates/${gradId}/resume-preferences`, {
      method: 'PATCH',
      token,
      body: {
        preferences: createCanonicalDefaultPreferences('classic', 'en'),
        expected_updated_at: null,
      },
    });
    assert.equal(staleNullSave.status, 409);
    assert.equal(staleNullSave.json.code, 'concurrent_update');
  } finally {
    clearAllDemoWorkspaces();
    resetAllRateLimits();
  }
});

test('Task 2 Regression: Employer Talent Search masked preview returns opaque alias/ID with zero name, contact-fragment, or readable-ID leakage across all access states', async () => {
  clearAllDemoWorkspaces();
  resetAllRateLimits();

  const mock = await startMockPostgrestServer();
  const prevUrl = process.env.SUPABASE_URL;
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const now = new Date().toISOString();

  try {
    process.env.SUPABASE_URL = mock.url;
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_task2_privacy_test';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const hash = hashPassword('PrivacyTest2026!');

    // Companies: Verified A, Verified B, Revoked C
    mock.state.tables.companies.push(
      {
        id: 'comp-priv-a',
        name: 'Partner Alpha Sdn Bhd',
        industry_sector: 'Engineering',
        location: 'Kota Kinabalu',
        contact_person: 'HR Alpha',
        contact_email: 'hr@alpha.example.invalid',
        contact_phone: '+60 88-111222',
        verification_status: 'verified',
        loi_reference: 'UMS-CEDEC-LOI-2026-901',
        background_checked: true,
        safety_scope_notes: 'Verified partner',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-priv-b',
        name: 'Partner Beta Sdn Bhd',
        industry_sector: 'Manufacturing',
        location: 'Sandakan',
        contact_person: 'HR Beta',
        contact_email: 'hr@beta.example.invalid',
        contact_phone: '+60 89-222333',
        verification_status: 'verified',
        loi_reference: 'UMS-CEDEC-LOI-2026-902',
        background_checked: true,
        safety_scope_notes: 'Verified partner B',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: '',
        created_at: now,
      },
      {
        id: 'comp-priv-revoked',
        name: 'Revoked Partner Sdn Bhd',
        industry_sector: 'Logistics',
        location: 'Tawau',
        contact_person: 'HR Revoked',
        contact_email: 'hr@revoked.example.invalid',
        contact_phone: '+60 89-333444',
        verification_status: 'revoked',
        loi_reference: 'UMS-CEDEC-LOI-2026-903',
        background_checked: true,
        safety_scope_notes: '',
        reviewed_by: 'CEDeC Officer',
        reviewed_at: now,
        revocation_reason: 'LOI expired',
        created_at: now,
      }
    );

    mock.state.tables.users.push(
      { id: 'u-emp-a', email: 'hr@alpha.example.invalid', password_hash: hash, full_name: 'HR Alpha', role: 'employer', company_id: 'comp-priv-a', pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-emp-b', email: 'hr@beta.example.invalid', password_hash: hash, full_name: 'HR Beta', role: 'employer', company_id: 'comp-priv-b', pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-emp-rev', email: 'hr@revoked.example.invalid', password_hash: hash, full_name: 'HR Revoked', role: 'employer', company_id: 'comp-priv-revoked', pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-cedec-priv', email: 'officer@cedec.example.invalid', password_hash: hash, full_name: 'Officer Privacy', role: 'cedec_admin', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-grad-unref', email: 'zafirah.khalid@student.example.invalid', password_hash: hash, full_name: 'Zafirah Binti Khalid', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-grad-optout', email: 'hafiz.osman@student.example.invalid', password_hash: hash, full_name: 'Hafiz Bin Osman', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now },
      { id: 'u-grad-ref', email: 'nadia.wong@student.example.invalid', password_hash: hash, full_name: 'Nadia Wong Mei', role: 'graduate', company_id: null, pdpa_consent: true, pdpa_consent_at: now, created_at: now }
    );

    // Readable seed-like IDs + self-identifying fragments in free-text fields
    mock.state.tables.graduate_profiles.push(
      {
        id: 'grad-zafirah',
        user_id: 'u-grad-unref',
        full_name: 'Zafirah Binti Khalid',
        email: 'zafirah.khalid@student.example.invalid',
        phone: '+60 13-774 9912',
        institution: 'Universiti Malaysia Sabah (UMS)',
        faculty: 'Faculty of Engineering',
        qualification_level: 'Degree',
        programme: 'Software Engineering',
        graduation_year: 2026,
        transcript_status: 'Available',
        technical_skills: ['Python', 'SQL', 'Contact @zafirah_dev'],
        practical_skills: ['Solar PV'],
        soft_skills: ['Teamwork'],
        fyp_title: 'Microgrid Controller by Zafirah Binti Khalid (https://zafirah-portfolio.example.invalid)',
        fyp_summary: 'Reach zafirah.khalid@student.example.invalid',
        fyp_not_applicable: false,
        internship_org: 'Sabah Tech Lab',
        internship_role: 'Intern',
        internship_summary: 'Built dashboard',
        internship_not_applicable: false,
        certifications: ['AWS Cloud Practitioner'],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Embedded Systems',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediately',
        experience_years: 'Fresh Graduate',
        expected_salary_rm: 3200,
        languages: ['English', 'Bahasa Melayu'],
        portfolio_url: 'https://zafirah.example.invalid',
        career_summary: 'Call +60 13-774 9912',
        account_consent: true,
        employer_preview_consent: true,
        completion_score: 95,
        updated_at: now,
      },
      {
        id: 'grad-hafiz',
        user_id: 'u-grad-optout',
        full_name: 'Hafiz Bin Osman',
        email: 'hafiz.osman@student.example.invalid',
        phone: '+60 14-882 3301',
        institution: 'Politeknik Kota Kinabalu',
        faculty: 'Electrical Engineering',
        qualification_level: 'Diploma',
        programme: 'Electrical Engineering',
        graduation_year: 2025,
        transcript_status: 'Available',
        technical_skills: ['PLC'],
        practical_skills: ['Wiring'],
        soft_skills: ['Communication'],
        fyp_title: 'Smart Meter',
        fyp_summary: '',
        fyp_not_applicable: false,
        internship_org: '',
        internship_role: '',
        internship_summary: '',
        internship_not_applicable: true,
        certifications: [],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Automation',
        preferred_location: 'Sandakan',
        availability: 'Immediately',
        experience_years: 'Fresh Graduate',
        expected_salary_rm: 2600,
        languages: ['Bahasa Melayu'],
        portfolio_url: '',
        career_summary: '',
        account_consent: true,
        employer_preview_consent: false,
        completion_score: 85,
        updated_at: now,
      },
      {
        id: 'grad-nadia',
        user_id: 'u-grad-ref',
        full_name: 'Nadia Wong Mei',
        email: 'nadia.wong@student.example.invalid',
        phone: '+60 19-661 4450',
        institution: 'Universiti Malaysia Sabah (UMS)',
        faculty: 'Faculty of Computing',
        qualification_level: 'Degree',
        programme: 'Data Science',
        graduation_year: 2026,
        transcript_status: 'Available',
        technical_skills: ['Python', 'Machine Learning'],
        practical_skills: ['Data Visualisation'],
        soft_skills: ['Analysis'],
        fyp_title: 'Aquaculture Telemetry by Nadia Wong',
        fyp_summary: 'Internal summary',
        fyp_not_applicable: false,
        internship_org: 'Borneo Data',
        internship_role: 'Analyst Intern',
        internship_summary: '',
        internship_not_applicable: false,
        certifications: ['TensorFlow'],
        employment_status: 'Looking for STEM/TVET Job',
        employment_status_updated_at: now,
        preferred_field: 'Data Analytics',
        preferred_location: 'Kota Kinabalu',
        availability: 'Immediately',
        experience_years: 'Fresh Graduate',
        expected_salary_rm: 3500,
        languages: ['English', 'Mandarin'],
        portfolio_url: 'https://nadia.example.invalid',
        career_summary: '',
        account_consent: true,
        employer_preview_consent: true,
        completion_score: 96,
        updated_at: now,
      }
    );

    // Private profile data that must NEVER leak
    mock.state.tables.graduate_private_profiles.push({
      graduate_id: 'grad-zafirah',
      user_id: 'u-grad-unref',
      professional_references: [
        {
          id: 'ref-secret-1',
          name: 'Prof Secret Referee',
          position: 'Dean',
          organisation: 'UMS',
          relationship: 'Supervisor',
          email: 'referee@secret.example.invalid',
          phone: '+60 88-999999',
          consent_attested: true,
          consent_attested_at: now,
        },
      ],
      profile_photo_path: 'private-photos/u-grad-unref/portrait.webp',
      resume_preferences: { schema_version: 1, template_id: 'executive', language: 'en' },
      updated_at: now,
    });

    // Valid referral ONLY for Nadia -> Company A
    mock.state.tables.referrals.push({
      id: 'ref-priv-nadia-a',
      graduate_id: 'grad-nadia',
      company_id: 'comp-priv-a',
      recommended_position: 'Junior Data Analyst',
      status: 'Referred',
      cedec_notes: 'Strong analytical background',
      employer_notes: '',
      referred_by: 'Officer Privacy',
      referred_at: now,
      updated_at: now,
    });

    const empAToken = (await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'hr@alpha.example.invalid', password: 'PrivacyTest2026!' } })).json.token as string;
    const empBToken = (await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'hr@beta.example.invalid', password: 'PrivacyTest2026!' } })).json.token as string;
    const empRevToken = (await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'hr@revoked.example.invalid', password: 'PrivacyTest2026!' } })).json.token as string;
    const cedecToken = (await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'officer@cedec.example.invalid', password: 'PrivacyTest2026!' } })).json.token as string;
    const gradToken = (await apiRequest('/api/auth/login', { method: 'POST', body: { email: 'zafirah.khalid@student.example.invalid', password: 'PrivacyTest2026!' } })).json.token as string;

    // 1. Employer A Talent Search list: consented candidates appear ONLY with opaque alias + opaque ID (even Nadia who has a referral!)
    const listA = await apiRequest('/api/graduates', { token: empAToken });
    assert.equal(listA.status, 200);
    assert.equal(listA.json.graduates.length, 2, 'Opted-out candidate must be excluded');
    const listAJson = JSON.stringify(listA.json.graduates);
    for (const forbidden of [
      'Zafirah',
      'Khalid',
      'zafirah',
      'grad-zafirah',
      'Nadia',
      'Wong',
      'nadia',
      'grad-nadia',
      'Hafiz',
      'Osman',
      'grad-hafiz',
      'student.example.invalid',
      '***@',
      '9912',
      '4450',
      '774',
      '661',
      'zafirah-portfolio',
      'Prof Secret Referee',
      'portrait.webp',
      'resume_preferences',
      'professional_references',
    ]) {
      assert.equal(listAJson.toLowerCase().includes(forbidden.toLowerCase()), false, `Masked list leaked forbidden fragment`);
    }
    for (const item of listA.json.graduates) {
      assert.match(item.full_name, /^Candidate #[0-9A-F]{6}$/);
      assert.match(item.id, /^preview-[0-9a-f]{16}$/);
      assert.equal(item.email, '');
      assert.equal(item.phone, '');
      assert.equal(item.portfolio_url, '');
      assert.equal(item.is_masked_preview, true);
    }

    // 2. Employer A direct detail for consented unreferred candidate: ALSO opaque alias + opaque ID
    const detailUnref = await apiRequest('/api/graduates/grad-zafirah', { token: empAToken });
    assert.equal(detailUnref.status, 200);
    assert.match(detailUnref.json.profile.full_name, /^Candidate #[0-9A-F]{6}$/);
    assert.match(detailUnref.json.profile.id, /^preview-[0-9a-f]{16}$/);
    assert.equal(detailUnref.json.profile.email, '');
    assert.equal(detailUnref.json.profile.phone, '');
    assert.equal(JSON.stringify(detailUnref.json.profile).toLowerCase().includes('zafirah'), false);

    // 3. Opted-out candidate: 403 on direct detail
    const detailOptOut = await apiRequest('/api/graduates/grad-hafiz', { token: empAToken });
    assert.equal(detailOptOut.status, 403);

    // 4. Valid referral for Employer A: authorised referral detail & referrals list preserve full authorised access
    const detailRefA = await apiRequest('/api/graduates/grad-nadia', { token: empAToken });
    assert.equal(detailRefA.status, 200);
    assert.equal(detailRefA.json.profile.is_masked_preview, false);
    assert.equal(detailRefA.json.profile.full_name, 'Nadia Wong Mei');
    assert.equal(detailRefA.json.profile.email, 'nadia.wong@student.example.invalid');

    // 5. Different company (Employer B): Nadia is NOT referred to B, so B only sees masked opaque preview
    const detailRefB = await apiRequest('/api/graduates/grad-nadia', { token: empBToken });
    assert.equal(detailRefB.status, 200);
    assert.equal(detailRefB.json.profile.is_masked_preview, true);
    assert.match(detailRefB.json.profile.full_name, /^Candidate #[0-9A-F]{6}$/);
    assert.equal(JSON.stringify(detailRefB.json.profile).toLowerCase().includes('nadia'), false);

    // 6. Revoked employer: empty list and 403 on detail
    assert.deepEqual((await apiRequest('/api/graduates', { token: empRevToken })).json.graduates, []);
    assert.equal((await apiRequest('/api/graduates/grad-zafirah', { token: empRevToken })).status, 403);

    // 7. Filters: searching real name returns 0 results (no name oracle); skill/language/salary filters work
    assert.equal((await apiRequest('/api/graduates?q=Zafirah', { token: empAToken })).json.graduates.length, 0);
    assert.equal((await apiRequest('/api/graduates?skill=Python', { token: empAToken })).json.graduates.length, 2);
    assert.equal((await apiRequest('/api/graduates?language=Mandarin', { token: empAToken })).json.graduates.length, 1);
    assert.equal((await apiRequest('/api/graduates?max_salary=3300', { token: empAToken })).json.graduates.length, 1);

    // 8. Owner profile & CEDeC directory remain intact with real names and IDs
    const ownList = await apiRequest('/api/graduates', { token: gradToken });
    assert.equal(ownList.status, 200);
    assert.equal(ownList.json.graduates[0].id, 'grad-zafirah');
    assert.equal(ownList.json.graduates[0].full_name, 'Zafirah Binti Khalid');

    const cedecList = await apiRequest('/api/graduates', { token: cedecToken });
    assert.equal(cedecList.status, 200);
    assert.equal(cedecList.json.graduates.length, 3);
    assert.ok(cedecList.json.graduates.some((g: any) => g.full_name === 'Zafirah Binti Khalid'));
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
    clearAllDemoWorkspaces();
    resetAllRateLimits();
    await mock.close();
  }
});

test('Task 3 Regression: duplicate active employer hiring requests are blocked with 409', async () => {
  const demoEmp = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'employer' },
  });
  assert.equal(demoEmp.status, 200);
  const empToken = demoEmp.json.token as string;

  const payload = {
    job_title: 'Solar QC Analyst',
    headcount: 2,
    required_qualification: 'Bachelor Degree or TVET Diploma',
    technical_skills: ['SPC', 'Testing'],
    expected_intake_date: '2099-08-15',
    salary_range: 'RM 3,000',
    language_requirements: 'English',
    additional_notes: 'Lab shift',
  };

  const first = await apiRequest('/api/demands', {
    method: 'POST',
    token: empToken,
    body: payload,
  });
  assert.equal(first.status, 201);
  const demandId = first.json.demand.id as string;

  const dup = await apiRequest('/api/demands', {
    method: 'POST',
    token: empToken,
    body: { ...payload, job_title: '  solar qc analyst  ' },
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, 'duplicate');

  // Mark Fulfilled as CEDeC in the same demo workspace, then re-submission succeeds
  const demoCedec = await apiRequest('/api/auth/demo', {
    method: 'POST',
    token: empToken,
    body: { role: 'cedec_admin' },
  });
  assert.equal(demoCedec.status, 200);
  const cedecToken = demoCedec.json.token as string;

  const fulfill = await apiRequest(`/api/demands/${demandId}`, {
    method: 'PATCH',
    token: cedecToken,
    body: { status: 'Fulfilled' },
  });
  assert.equal(fulfill.status, 200);

  const afterFulfill = await apiRequest('/api/demands', {
    method: 'POST',
    token: empToken,
    body: payload,
  });
  assert.equal(afterFulfill.status, 201);
});









