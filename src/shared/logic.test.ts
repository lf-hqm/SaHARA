import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeduplicatedGraduatesCsv,
  calculateProfileCompletion,
  canReceiveReferral,
  computeAnalytics,
  containsSensitiveIdData,
  findSensitiveIdField,
  getConfirmPasswordStatus,
  getFirstName,
  getProfileChecklist,
  isValidEmailAddress,
  isValidRegistrationPassword,
  maskGraduateForEmployerPreview,
  sanitizeCsvCell,
  validateCompanyVerificationFields,
  validateCompanyVerificationInput,
  validateEmployerDemandInput,
  validateExpectedSalary,
  validateGraduateWizardStep,
  validateLoginInput,
  validateNewCompanyInput,
  validatePortfolioUrl,
  validateRegistrationPasswordPair,
  type WizardStepValidationInput,
} from './logic';
import type { Company, EmployerDemand, GraduateProfile, Referral } from './types';

function makeSampleGraduate(overrides: Partial<GraduateProfile> = {}): GraduateProfile {
  return {
    id: 'grad-1',
    user_id: 'user-1',
    full_name: 'Aisyah Binti Rahman',
    email: 'aisyah.stem@gmail.com',
    phone: '013-8824190',
    institution: 'Universiti Malaysia Sabah (UMS)',
    faculty: 'Faculty of Computing & Informatics',
    qualification_level: 'Bachelor Degree',
    programme: 'Software Engineering',
    graduation_year: 2026,
    transcript_status: 'Temporary / Provisional Transcript',
    technical_skills: ['TypeScript', 'Python', 'SQL'],
    practical_skills: ['System Testing & QA'],
    soft_skills: ['Team Collaboration'],
    fyp_title: 'Solar Microgrid Telemetry Dashboard',
    fyp_summary: 'Built a real-time solar inverter alert system.',
    fyp_not_applicable: false,
    internship_org: 'Sabah Digital Labs',
    internship_role: 'Junior Web Intern',
    internship_summary: 'Maintained internal APIs.',
    internship_not_applicable: false,
    certifications: [],
    employment_status: 'Looking for STEM/TVET Job',
    employment_status_updated_at: '2026-11-20T08:00:00.000Z',
    preferred_field: 'Software Engineering',
    preferred_location: 'Kota Kinabalu',
    availability: 'Immediate',
    experience_years: 'Less than 1 year (Internship)',
    expected_salary_rm: 3000,
    languages: ['Bahasa Melayu', 'English'],
    portfolio_url: 'https://github.com/aisyah-demo',
    career_summary: 'Software engineering graduate focused on web systems.',
    account_consent: true,
    employer_preview_consent: false,
    completion_score: 100,
    updated_at: '2026-11-20T08:00:00.000Z',
    ...overrides,
  };
}

test('calculateProfileCompletion returns low score for empty defaults and 100 for complete profile', () => {
  const minimal = calculateProfileCompletion({
    full_name: 'Ali',
    email: 'ali@example.com',
  });
  assert.equal(minimal, 15);

  const complete = calculateProfileCompletion(makeSampleGraduate());
  assert.equal(complete, 100);

  const checklist = getProfileChecklist(makeSampleGraduate({ employment_status: '' }));
  const employmentItem = checklist.find((item) => item.id === 'employment');
  assert.equal(employmentItem?.completed, false);
});

test('containsSensitiveIdData blocks MyKad numbers (hyphenated, 12-digit, space-separated) and forbidden field keys while allowing Malaysian +6011 numbers', () => {
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', notes: 'IC: 010512-12-0942' }).blocked, true);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', notes: 'IC: 010512 12 0942' }).blocked, true);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', notes: 'IC: 010512120942' }).blocked, true);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', mykad_image: 'data:...' }).blocked, true);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', home_address: 'Lot 12 KK' }).blocked, true);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', phone: '013-8824190' }).blocked, false);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', phone: '+601112345678' }).blocked, false);
  assert.equal(containsSensitiveIdData({ full_name: 'Aisyah', contact_phone: '601112345678' }).blocked, false);
});

test('validatePortfolioUrl rejects javascript:, data:, vbscript:, and file: schemes', () => {
  assert.equal(validatePortfolioUrl('javascript:alert(1)').valid, false);
  assert.equal(validatePortfolioUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(validatePortfolioUrl('vbscript:msgbox(1)').valid, false);
  assert.equal(validatePortfolioUrl('file:///etc/passwd').valid, false);
  assert.equal(validatePortfolioUrl('https://linkedin.com/in/aisyah').valid, true);
  assert.equal(validatePortfolioUrl('github.com/aisyah-sabah').valid, true);
  assert.equal(validatePortfolioUrl('').valid, true);
});

test('company verification requires genuine LOI reference, officer, notes, and background check', () => {
  const missingAll = validateCompanyVerificationInput({
    background_checked: false,
    loi_reference: 'TBD',
    reviewed_by: '',
    safety_scope_notes: 'ok',
  });
  assert.equal(missingAll.valid, false);
  assert.ok(missingAll.errors.length >= 3);

  const valid = validateCompanyVerificationInput({
    background_checked: true,
    loi_reference: 'UMS-CEDeC-LOI-2026-014',
    reviewed_by: 'Dr. Thara Nair',
    safety_scope_notes: 'Verified SSM registration and industrial placement scope in KKIP.',
  });
  assert.equal(valid.valid, true);
});

test('canReceiveReferral strictly blocks pending or revoked companies', () => {
  assert.equal(
    canReceiveReferral({
      verification_status: 'verified',
      background_checked: true,
      loi_reference: 'UMS-LOI-2026-001',
    }),
    true
  );
  assert.equal(
    canReceiveReferral({
      verification_status: 'pending',
      background_checked: false,
      loi_reference: '',
    }),
    false
  );
  assert.equal(
    canReceiveReferral({
      verification_status: 'revoked',
      background_checked: true,
      loi_reference: 'UMS-LOI-2026-001',
    }),
    false
  );
});

test('maskGraduateForEmployerPreview respects opt-in consent and masks personal contact info', () => {
  const unconsented = makeSampleGraduate({ employer_preview_consent: false });
  assert.equal(maskGraduateForEmployerPreview(unconsented), null);

  const consented = makeSampleGraduate({ employer_preview_consent: true });
  const masked = maskGraduateForEmployerPreview(consented);
  assert.ok(masked);
  assert.equal(masked?.email.includes('***@'), true);
  assert.equal(masked?.phone.includes('***'), true);
  assert.equal(masked?.portfolio_url, '');
});

test('CSV sanitizer neutralizes spreadsheet formulas and deduplicates graduate emails', () => {
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `'+SUM(A1:A2)`);
  assert.equal(sanitizeCsvCell('Normal Name'), 'Normal Name');

  const g1 = makeSampleGraduate({ id: 'g1', email: 'aisyah@gmail.com', full_name: '=CMD|bad' });
  const g2 = makeSampleGraduate({ id: 'g2', email: 'AISYAH@gmail.com', full_name: 'Duplicate' });
  const csv = buildDeduplicatedGraduatesCsv([g1, g2]);
  const lines = csv.split('\n');
  // Notice line + header + 1 deduplicated graduate row = 3 lines
  assert.equal(lines.length, 3);
  assert.ok(lines[2].includes(`'=CMD|bad`));
});

test('computeAnalytics aggregates counts accurately from actual records', () => {
  const grads: GraduateProfile[] = [
    makeSampleGraduate({ id: 'g1', employment_status: 'Looking for STEM/TVET Job', graduation_year: 2026 }),
    makeSampleGraduate({ id: 'g2', employment_status: 'Self-Employed / Freelance / Gig Work', graduation_year: 2025 }),
    makeSampleGraduate({ id: 'g3', employment_status: 'Working in Field', graduation_year: 2026, completion_score: 60 }),
  ];
  const companies: Company[] = [
    {
      id: 'c1',
      name: 'Kibing Solar Sabah',
      industry_sector: 'Renewable Energy',
      location: 'KKIP',
      contact_person: 'HR Manager',
      contact_email: 'hr@kibing.my',
      contact_phone: '088-111222',
      verification_status: 'verified',
      loi_reference: 'UMS-LOI-2026-001',
      background_checked: true,
      safety_scope_notes: 'Verified KKIP solar plant.',
      reviewed_by: 'CEDeC Officer',
      reviewed_at: '2026-10-01T00:00:00.000Z',
      revocation_reason: '',
      created_at: '2026-09-01T00:00:00.000Z',
    },
    {
      id: 'c2',
      name: 'Unverified Tech Sdn Bhd',
      industry_sector: 'IT',
      location: 'Kota Kinabalu',
      contact_person: 'Admin',
      contact_email: 'info@unverified.my',
      contact_phone: '',
      verification_status: 'pending',
      loi_reference: '',
      background_checked: false,
      safety_scope_notes: '',
      reviewed_by: '',
      reviewed_at: null,
      revocation_reason: '',
      created_at: '2026-10-01T00:00:00.000Z',
    },
  ];
  const referrals: Referral[] = [
    {
      id: 'r1',
      graduate_id: 'g1',
      company_id: 'c1',
      recommended_position: 'Junior Engineer',
      status: 'Shortlisted',
      cedec_notes: 'Strong FYP',
      employer_notes: '',
      referred_by: 'CEDeC',
      referred_at: '2026-11-01T00:00:00.000Z',
      updated_at: '2026-11-02T00:00:00.000Z',
    },
  ];
  const demands: EmployerDemand[] = [];

  const stats = computeAnalytics(grads, companies, referrals, demands, new Date('2026-12-15T00:00:00.000Z').getTime());
  assert.equal(stats.total_graduates, 3);
  assert.equal(stats.seeking_employment, 1);
  assert.equal(stats.self_employed_gig, 1);
  assert.equal(stats.employed_in_field, 1);
  assert.equal(stats.verified_companies, 1);
  assert.equal(stats.pending_companies, 1);
  assert.equal(stats.active_referrals, 1);
  assert.equal(stats.profiles_requiring_updates, 1);
});

test('getFirstName preserves academic and Malaysian honorific titles', () => {
  assert.equal(getFirstName('Dr. Thara Nair'), 'Dr. Thara');
  assert.equal(getFirstName('Puan Nurul Huda Aziz'), 'Puan Nurul');
  assert.equal(getFirstName('Aisyah Binti Rahman'), 'Aisyah');
  assert.equal(getFirstName(''), 'there');
});

test('registration password confirmation enforces strength, exact case-sensitive matching, no trimming, and non-premature inline status', () => {
  // 1. Both empty
  assert.equal(isValidRegistrationPassword(''), false);
  assert.deepEqual(validateRegistrationPasswordPair('', ''), {
    valid: false,
    reason: 'weak_password',
  });
  assert.equal(getConfirmPasswordStatus('', '', false), 'idle');
  assert.equal(getConfirmPasswordStatus('', '', true), 'missing');

  // 2. Valid password, empty confirmation
  assert.equal(isValidRegistrationPassword('Sabah2026!'), true);
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!', ''), {
    valid: false,
    reason: 'missing_confirmation',
  });
  assert.equal(getConfirmPasswordStatus('Sabah2026!', '', false), 'idle');
  assert.equal(getConfirmPasswordStatus('Sabah2026!', '', true), 'missing');

  // 3. Mismatched passwords
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!', 'Sabah2027!'), {
    valid: false,
    reason: 'mismatch',
  });
  assert.equal(getConfirmPasswordStatus('Sabah2026!', 'Sabah2027!', true), 'mismatch');

  // 4. Exact match
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!', 'Sabah2026!'), {
    valid: true,
    reason: 'valid',
  });
  assert.equal(getConfirmPasswordStatus('Sabah2026!', 'Sabah2026!', true), 'match');

  // 5. Case-sensitive check (uppercase vs lowercase)
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!', 'sabah2026!'), {
    valid: false,
    reason: 'mismatch',
  });
  assert.equal(getConfirmPasswordStatus('Sabah2026!', 'sabah2026!', true), 'mismatch');

  // 6. Do not trim or silently modify passwords
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!', ' Sabah2026!'), {
    valid: false,
    reason: 'mismatch',
  });
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026! ', 'Sabah2026!'), {
    valid: false,
    reason: 'mismatch',
  });

  // 7. Original password changed after matching immediately invalidates confirmation
  assert.equal(getConfirmPasswordStatus('Sabah2026!x', 'Sabah2026!', true), 'mismatch');
  assert.deepEqual(validateRegistrationPasswordPair('Sabah2026!x', 'Sabah2026!'), {
    valid: false,
    reason: 'mismatch',
  });

  // 8. Weak password blocked even when both fields match identically
  assert.deepEqual(validateRegistrationPasswordPair('short1', 'short1'), {
    valid: false,
    reason: 'weak_password',
  });
  assert.deepEqual(validateRegistrationPasswordPair('onlyletters', 'onlyletters'), {
    valid: false,
    reason: 'weak_password',
  });
  assert.deepEqual(validateRegistrationPasswordPair('12345678', '12345678'), {
    valid: false,
    reason: 'weak_password',
  });
});

function makeValidWizardInput(
  overrides: Partial<WizardStepValidationInput> = {}
): WizardStepValidationInput {
  return {
    full_name: 'Aisyah Binti Rahman',
    email: 'aisyah.stem@gmail.com',
    password: 'Sabah2026!',
    confirmPassword: 'Sabah2026!',
    phone: '013-8824190',
    institution: 'Universiti Malaysia Sabah (UMS)',
    faculty: 'Faculty of Computing & Informatics',
    qualification_level: 'Bachelor Degree',
    programme: 'Software Engineering',
    graduation_year: '2026',
    fyp_title: 'Solar Microgrid Telemetry',
    fyp_summary: 'Real-time alert dashboard for KKIP solar installations.',
    internship_org: 'Sabah Digital Labs',
    internship_role: 'Junior Web Intern',
    internship_summary: 'Built REST APIs.',
    preferred_field: 'Software Engineering',
    expected_salary_rm: '3000',
    portfolio_url: 'https://github.com/aisyah-sabah',
    account_consent: true,
    ...overrides,
  };
}

test('isValidEmailAddress, findSensitiveIdField, and validateExpectedSalary enforce inline rules', () => {
  assert.equal(isValidEmailAddress('aisyah@ums.edu.my'), true);
  assert.equal(isValidEmailAddress('  aisyah@gmail.com  '), true);
  assert.equal(isValidEmailAddress(''), false);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('user@domain'), false);

  const pdpaHit = findSensitiveIdField({
    full_name: 'Aisyah',
    fyp_summary: 'My IC is 010512-12-0942',
  });
  assert.equal(pdpaHit?.field, 'fyp_summary');
  assert.equal(
    findSensitiveIdField({ full_name: 'Aisyah', phone: '+601112345678' }),
    null
  );

  assert.equal(validateExpectedSalary('').valid, true);
  assert.equal(validateExpectedSalary(null).valid, true);
  assert.equal(validateExpectedSalary('0').valid, true);
  assert.equal(validateExpectedSalary('3500').valid, true);
  assert.equal(validateExpectedSalary('1000000').valid, true);
  assert.equal(validateExpectedSalary('-500').valid, false);
  assert.equal(validateExpectedSalary('1000001').valid, false);
  assert.equal(validateExpectedSalary('2500.50').valid, false);
  assert.equal(validateExpectedSalary('abc').valid, false);
});

test('validateLoginInput maps invalid email and missing password to their respective fields', () => {
  assert.deepEqual(validateLoginInput('', ''), {
    email: 'invalid_email',
    password: 'missing_password',
  });
  assert.deepEqual(validateLoginInput('bad-email', 'secret'), {
    email: 'invalid_email',
  });
  assert.deepEqual(validateLoginInput('user@example.com', ''), {
    password: 'missing_password',
  });
  assert.deepEqual(validateLoginInput('user@example.com', 'Sabah2026!'), {});
});

test('validateCompanyVerificationFields maps every company review rule to its exact field', () => {
  const empty = validateCompanyVerificationFields({
    background_checked: false,
    loi_reference: '',
    reviewed_by: '',
    safety_scope_notes: 'short',
  });
  assert.equal(empty.valid, false);
  assert.ok(empty.fieldErrors.background_checked);
  assert.ok(empty.fieldErrors.loi_reference);
  assert.ok(empty.fieldErrors.reviewed_by);
  assert.ok(empty.fieldErrors.safety_scope_notes);

  const placeholderLoi = validateCompanyVerificationFields({
    background_checked: true,
    loi_reference: 'TBD',
    reviewed_by: 'Dr. Thara Nair',
    safety_scope_notes: 'Verified KKIP manufacturing premises.',
  });
  assert.equal(placeholderLoi.valid, false);
  assert.deepEqual(Object.keys(placeholderLoi.fieldErrors), ['loi_reference']);

  const valid = validateCompanyVerificationFields({
    background_checked: true,
    loi_reference: 'UMS-CEDeC-LOI-2026-019',
    reviewed_by: 'Dr. Thara Nair',
    safety_scope_notes: 'Verified KKIP manufacturing premises.',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.fieldErrors, {});
});

test('validateNewCompanyInput flags missing fields, bad email, and PDPA MyKad entries per field', () => {
  const empty = validateNewCompanyInput({
    name: '',
    industry_sector: 'A',
    location: '',
    contact_person: '',
    contact_email: 'invalid',
    contact_phone: '',
  });
  assert.deepEqual(empty, {
    name: 'required_name',
    industry_sector: 'required_sector',
    location: 'required_location',
    contact_person: 'required_contact_person',
    contact_email: 'invalid_contact_email',
  });

  const pdpa = validateNewCompanyInput({
    name: 'Sabah Robotics Sdn Bhd',
    industry_sector: 'Automation',
    location: 'KKIP',
    contact_person: 'Encik Hafiz 990101-12-5544',
    contact_email: 'hr@sabahrobotics.my',
    contact_phone: '088-234567',
  });
  assert.deepEqual(pdpa, { contact_person: 'pdpa_mykad' });

  const valid = validateNewCompanyInput({
    name: 'Sabah Robotics Sdn Bhd',
    industry_sector: 'Automation',
    location: 'KKIP',
    contact_person: 'Encik Hafiz',
    contact_email: 'hr@sabahrobotics.my',
    contact_phone: '+601112345678',
  });
  assert.deepEqual(valid, {});
});

test('validateEmployerDemandInput enforces job title, headcount bounds, qualification, intake date, and PDPA guard', () => {
  const empty = validateEmployerDemandInput({
    job_title: '',
    headcount: '',
    required_qualification: '',
    expected_intake_date: '',
  });
  assert.deepEqual(empty, {
    job_title: 'invalid_job_title',
    headcount: 'invalid_headcount',
    required_qualification: 'required_qualification',
    expected_intake_date: 'required_intake_date',
  });

  for (const badHeadcount of ['0', '201', '-1', '1.5', 'abc']) {
    const res = validateEmployerDemandInput({
      job_title: 'Junior QA Engineer',
      headcount: badHeadcount,
      required_qualification: 'Bachelor Degree',
      expected_intake_date: '2026-09-01',
    });
    assert.deepEqual(res, { headcount: 'invalid_headcount' });
  }

  const pdpa = validateEmployerDemandInput({
    job_title: 'Junior QA Engineer',
    headcount: '3',
    required_qualification: 'Bachelor Degree',
    expected_intake_date: '2026-09-01',
    additional_notes: 'Include IC 010512-12-0942',
  });
  assert.deepEqual(pdpa, { additional_notes: 'pdpa_mykad' });

  const valid = validateEmployerDemandInput({
    job_title: 'Junior QA Engineer',
    headcount: '5',
    required_qualification: 'Bachelor Degree',
    expected_intake_date: '2026-09-01',
    salary_range: 'RM 2,800 – RM 3,400',
    technical_skills: ['TypeScript', 'SQL'],
  });
  assert.deepEqual(valid, {});
});

test('validateGraduateWizardStep validates Steps 1 to 5 with field-specific codes', () => {
  // Step 1: empty fields
  const s1Empty = validateGraduateWizardStep(
    1,
    makeValidWizardInput({
      full_name: '',
      email: '',
      password: '',
      confirmPassword: '',
    })
  );
  assert.deepEqual(s1Empty, {
    full_name: 'required_name',
    email: 'required_email',
    password: 'required_password',
    confirm_password: 'required_confirm_password',
  });

  // Step 1: invalid email, weak password, matching confirm password (weak password still flagged)
  const s1Weak = validateGraduateWizardStep(
    1,
    makeValidWizardInput({
      email: 'not-valid',
      password: 'abc',
      confirmPassword: 'abc',
    })
  );
  assert.deepEqual(s1Weak, {
    email: 'invalid_email',
    password: 'weak_password',
  });

  // Step 1: valid password, mismatched confirm password
  const s1Mismatch = validateGraduateWizardStep(
    1,
    makeValidWizardInput({
      password: 'Sabah2026!',
      confirmPassword: 'Sabah2027!',
    })
  );
  assert.deepEqual(s1Mismatch, {
    confirm_password: 'password_mismatch',
  });

  // Step 2: required education fields
  const s2Empty = validateGraduateWizardStep(
    2,
    makeValidWizardInput({
      institution: '',
      qualification_level: '',
      programme: '',
      graduation_year: '',
    })
  );
  assert.deepEqual(s2Empty, {
    institution: 'required_institution',
    qualification_level: 'required_qualification',
    programme: 'required_programme',
    graduation_year: 'required_grad_year',
  });

  // Step 3: PDPA MyKad guard mapped to offending field
  const s3Pdpa = validateGraduateWizardStep(
    3,
    makeValidWizardInput({
      internship_summary: 'HR recorded IC 010512120942',
    })
  );
  assert.deepEqual(s3Pdpa, { internship_summary: 'pdpa_mykad' });

  // Step 4: invalid salary & dangerous portfolio URL
  const s4Bad = validateGraduateWizardStep(
    4,
    makeValidWizardInput({
      expected_salary_rm: '-100',
      portfolio_url: 'javascript:alert(1)',
    })
  );
  assert.deepEqual(s4Bad, {
    expected_salary_rm: 'invalid_salary',
    portfolio_url: 'invalid_portfolio',
  });

  // Step 5: required consent
  const s5NoConsent = validateGraduateWizardStep(
    5,
    makeValidWizardInput({ account_consent: false })
  );
  assert.deepEqual(s5NoConsent, { account_consent: 'required_consent' });

  // Valid across all 5 steps
  for (const step of [1, 2, 3, 4, 5] as const) {
    assert.deepEqual(validateGraduateWizardStep(step, makeValidWizardInput()), {});
  }
});


