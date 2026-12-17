import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiRouter } from './apiRouter';
import { resetAllRateLimits } from './security';

let server: Server;
let baseUrl = '';

const originalSupabaseUrl = process.env.SUPABASE_URL;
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
  const adminLogin = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'cedec_admin' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  // Admin CANNOT silently toggle graduate's explicit employer_preview_consent to true
  const forcedConsent = await apiRequest('/api/graduates/grad-ivan', {
    method: 'PATCH',
    token: adminToken,
    body: {
      employer_preview_consent: true,
      career_summary: 'Officer editorial check note',
    },
  });
  assert.equal(forcedConsent.status, 200);
  assert.equal(forcedConsent.json.profile.employer_preview_consent, false);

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
    body: { role: 'cedec_admin' },
  });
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
    assert.ok(grad.email.includes('***@'), 'Email must be masked in employer preview');
    assert.ok(grad.phone.includes('***'), 'Phone must be masked in employer preview');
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

test('7. Demo Mode isolation when persistent Supabase storage is configured (blocks demo login, rejects demo tokens, fails closed)', async () => {
  // Mint a valid demo token while still in demo mode
  const demoLogin = await apiRequest('/api/auth/demo', {
    method: 'POST',
    body: { role: 'cedec_admin' },
  });
  assert.equal(demoLogin.status, 200);
  const demoAdminToken = demoLogin.json.token as string;

  // Switch environment to Supabase-configured mode (pointing to an unreachable endpoint to test fail-closed behavior)
  process.env.SUPABASE_URL = 'http://127.0.0.1:1';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'simulated-service-role-key';

  try {
    const health = await apiRequest('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.storage_mode, 'supabase');
    assert.equal(health.json.is_demo_mode, false);

    // Demo login endpoint MUST return 403 when persistent storage is configured
    const demoBlocked = await apiRequest('/api/auth/demo', {
      method: 'POST',
      body: { role: 'cedec_admin' },
    });
    assert.equal(demoBlocked.status, 403);

    // A demo-signed JWT MUST be rejected (401) in persistent storage mode
    const crossMode = await apiRequest('/api/graduates', { token: demoAdminToken });
    assert.equal(crossMode.status, 401);

    // Login MUST fail closed (503) rather than falling back to in-memory demo accounts
    const loginFailClosed = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin.cedec@ums.edu.my', password: 'Cedec2026!' },
    });
    assert.equal(loginFailClosed.status, 503);
  } finally {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});
