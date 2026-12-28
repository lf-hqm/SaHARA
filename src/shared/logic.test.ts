import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVAILABILITY_OPTIONS,
  EXPERIENCE_YEARS_OPTIONS,
  GRADUATION_YEAR_MAX,
  GRADUATION_YEAR_MIN,
  GRADUATION_YEAR_OPTIONS,
  PROFILE_ARRAY_MAX_ITEMS,
  PROFILE_ARRAY_MAX_ITEM_LENGTH,
  PROFILE_FIELD_MAX_LENGTHS,
  QUALIFICATION_LEVEL_OPTIONS,
  TRANSCRIPT_STATUS_OPTIONS,
  buildDeduplicatedGraduatesCsv,
  calculateProfileCompletion,
  canReceiveReferral,
  computeAnalytics,
  containsSensitiveIdData,
  findSensitiveIdField,
  getConfirmPasswordStatus,
  getFirstName,
  getProfileChecklist,
  getResumeContactItems,
  getResumeSkillsAndLanguages,
  isStandardAvailability,
  isStandardExperienceYears,
  isValidEmailAddress,
  isValidGraduationYear,
  isValidRegistrationPassword,
  maskEmail,
  maskGraduateForEmployerPreview,
  maskPhone,
  parseGraduationYear,
  sanitizeCsvCell,
  scrubContactInfoFromText,
  validateCompanyVerificationFields,
  validateCompanyVerificationInput,
  validateEmployerDemandInput,
  validateExpectedSalary,
  validateGraduateProfilePayload,
  validateGraduateWizardStep,
  validateLoginInput,
  validateNewCompanyInput,
  validatePortfolioUrl,
  validateProfileStringArray,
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
  assert.match(masked.full_name, /^Candidate #[0-9A-F]{6}$/);
  assert.match(masked.id, /^preview-[0-9a-f]{16}$/);
  assert.equal(masked.email, '');
  assert.equal(masked.phone, '');
  assert.equal(masked.portfolio_url, '');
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

test('FIX-01 & FIX-02: Graduation year options span 2035..1980 descending and completion scoring accepts full 1980–2035 range', () => {
  assert.equal(GRADUATION_YEAR_MIN, 1980);
  assert.equal(GRADUATION_YEAR_MAX, 2035);
  assert.equal(GRADUATION_YEAR_OPTIONS.length, 56);
  assert.equal(GRADUATION_YEAR_OPTIONS[0], 2035);
  assert.equal(GRADUATION_YEAR_OPTIONS[GRADUATION_YEAR_OPTIONS.length - 1], 1980);
  for (let i = 1; i < GRADUATION_YEAR_OPTIONS.length; i += 1) {
    assert.equal(GRADUATION_YEAR_OPTIONS[i - 1] - GRADUATION_YEAR_OPTIONS[i], 1);
  }

  for (const validYear of [1980, 2010, 2015, 2026, 2035]) {
    assert.equal(isValidGraduationYear(validYear), true);
    assert.deepEqual(parseGraduationYear(validYear), { valid: true, value: validYear });
    assert.deepEqual(parseGraduationYear(String(validYear)), { valid: true, value: validYear });
  }

  for (const invalidYear of [1979, 2036, 2024.5, NaN, Infinity, 'abc', true]) {
    assert.equal(isValidGraduationYear(invalidYear), false);
    assert.equal(parseGraduationYear(invalidYear).valid, false);
  }
  assert.deepEqual(parseGraduationYear(null), { valid: true, value: null });
  assert.deepEqual(parseGraduationYear(''), { valid: true, value: null });

  const baseProfile = makeSampleGraduate({
    technical_skills: [],
    practical_skills: [],
    soft_skills: [],
    fyp_title: '',
    fyp_not_applicable: false,
    internship_org: '',
    internship_not_applicable: false,
    employment_status: '',
    preferred_field: '',
    preferred_location: '',
    availability: '',
  });

  // Valid historical & future graduation years earn education checklist + 5 pts (50 vs 45)
  for (const yr of [1980, 2010, 2015, 2035]) {
    const p = { ...baseProfile, graduation_year: yr };
    const checklist = getProfileChecklist(p);
    const eduItem = checklist.find((item) => item.id === 'education');
    assert.equal(eduItem?.completed, true, `Year ${yr} must complete education checklist`);
    assert.equal(calculateProfileCompletion(p), 50);
  }

  // Out-of-range, fractional, and null graduation years must NOT earn education credit
  for (const yr of [1979, 2036, 2024.5, null]) {
    const p = { ...baseProfile, graduation_year: yr as number | null };
    const checklist = getProfileChecklist(p);
    const eduItem = checklist.find((item) => item.id === 'education');
    assert.equal(eduItem?.completed, false, `Year ${String(yr)} must not complete education checklist`);
    assert.equal(calculateProfileCompletion(p), 45);
  }
});

test('FIX-03, FIX-04 & FIX-07: Career summary wizard validation and standard option allowlists', () => {
  assert.deepEqual(AVAILABILITY_OPTIONS, [
    'Immediate',
    '2 Weeks Notice',
    '1 Month Notice',
    'After Graduation',
  ]);
  assert.deepEqual(EXPERIENCE_YEARS_OPTIONS, [
    'Fresh Graduate (No work experience yet)',
    'Less than 1 year (Internship)',
    '1–2 years',
    'More than 2 years',
  ]);
  assert.equal(QUALIFICATION_LEVEL_OPTIONS.length, 4);
  assert.equal(TRANSCRIPT_STATUS_OPTIONS.length, 3);

  assert.equal(isStandardAvailability('Immediate'), true);
  assert.equal(isStandardAvailability(''), true);
  assert.equal(isStandardAvailability('Available after June 2027'), false);
  assert.equal(isStandardExperienceYears('1–2 years'), true);
  assert.equal(isStandardExperienceYears('Legacy 5 years'), false);

  // Career summary optional in Step 4, accepts up to 1,000 chars, rejects > 1,000 and MyKad
  assert.deepEqual(
    validateGraduateWizardStep(4, makeValidWizardInput({ career_summary: '' })),
    {}
  );
  assert.deepEqual(
    validateGraduateWizardStep(4, makeValidWizardInput({ career_summary: 'a'.repeat(1000) })),
    {}
  );
  assert.deepEqual(
    validateGraduateWizardStep(4, makeValidWizardInput({ career_summary: 'a'.repeat(1001) })),
    { career_summary: 'max_length' }
  );
  assert.deepEqual(
    validateGraduateWizardStep(
      4,
      makeValidWizardInput({ career_summary: 'Contact me, IC 020514-12-5432' })
    ),
    { career_summary: 'pdpa_mykad' }
  );

  // Step 2 rejects out-of-range graduation years
  assert.deepEqual(
    validateGraduateWizardStep(2, makeValidWizardInput({ graduation_year: '1979' })),
    { graduation_year: 'invalid_grad_year' }
  );
  assert.deepEqual(
    validateGraduateWizardStep(2, makeValidWizardInput({ graduation_year: '2036' })),
    { graduation_year: 'invalid_grad_year' }
  );
  assert.deepEqual(
    validateGraduateWizardStep(2, makeValidWizardInput({ graduation_year: '1980' })),
    {}
  );
});

test('FIX-05 & FIX-06: Resume helper renders Languages independently of Skills and excludes preferred_location from header', () => {
  // FIX-06: Contact header never leaks preferred_location
  const withLocation = makeSampleGraduate({
    email: 'aisyah.stem@gmail.com',
    phone: '013-8824190',
    preferred_location: 'Kota Kinabalu',
    portfolio_url: 'https://github.com/aisyah-ums',
  });
  const headerItems = getResumeContactItems(withLocation);
  assert.deepEqual(
    headerItems.map((i) => i.value),
    ['aisyah.stem@gmail.com', '013-8824190', 'https://github.com/aisyah-ums']
  );
  assert.ok(!headerItems.some((i) => i.value.includes('Kota Kinabalu')));

  // FIX-05 Scenario 1: Both skills and languages
  const both = getResumeSkillsAndLanguages(
    makeSampleGraduate({
      technical_skills: ['TypeScript'],
      practical_skills: [],
      soft_skills: ['Team Collaboration'],
      languages: ['Bahasa Melayu', 'English'],
    })
  );
  assert.equal(both.hasAnySkills, true);
  assert.equal(both.hasLanguages, true);
  assert.deepEqual(both.languages, ['Bahasa Melayu', 'English']);

  // FIX-05 Scenario 2: Languages only, zero skills
  const langsOnly = getResumeSkillsAndLanguages(
    makeSampleGraduate({
      technical_skills: [],
      practical_skills: [],
      soft_skills: [],
      languages: ['Bahasa Melayu', 'Kadazandusun'],
    })
  );
  assert.equal(langsOnly.hasAnySkills, false);
  assert.equal(langsOnly.hasLanguages, true);
  assert.deepEqual(langsOnly.languages, ['Bahasa Melayu', 'Kadazandusun']);

  // FIX-05 Scenario 3: Skills only, zero languages
  const skillsOnly = getResumeSkillsAndLanguages(
    makeSampleGraduate({
      technical_skills: ['Python'],
      practical_skills: [],
      soft_skills: [],
      languages: [],
    })
  );
  assert.equal(skillsOnly.hasAnySkills, true);
  assert.equal(skillsOnly.hasLanguages, false);

  // FIX-05 Scenario 4: Neither skills nor languages
  const neither = getResumeSkillsAndLanguages(
    makeSampleGraduate({
      technical_skills: [],
      practical_skills: [],
      soft_skills: [],
      languages: [],
    })
  );
  assert.equal(neither.hasAnySkills, false);
  assert.equal(neither.hasLanguages, false);

  // FIX-05 Scenario 5: Null / missing / whitespace-only arrays do not throw
  const malformed = getResumeSkillsAndLanguages({
    technical_skills: null as unknown as string[],
    practical_skills: undefined as unknown as string[],
    soft_skills: ['   '],
    languages: ['  ', 'English'],
  });
  assert.equal(malformed.hasAnySkills, false);
  assert.equal(malformed.hasLanguages, true);
  assert.deepEqual(malformed.languages, ['English']);
});

test('FIX-08: Graduate profile payload validation enforces string lengths, array caps, runtime enums, and preserves unchanged legacy values', () => {
  // All 13 string field max lengths enforced
  for (const [field, limit] of Object.entries(PROFILE_FIELD_MAX_LENGTHS)) {
    const over =
      field === 'portfolio_url'
        ? `https://example.com/${'a'.repeat(limit)}`
        : 'x'.repeat(limit + 1);
    const res = validateGraduateProfilePayload({ [field]: over });
    assert.equal(res.valid, false, `Expected ${field} over ${limit} chars to fail`);
    assert.equal(res.field, field);
  }

  // Array type, max item count (50), and max item length (80)
  assert.equal(validateProfileStringArray('technical_skills', 'not-an-array').valid, false);
  assert.equal(validateProfileStringArray('technical_skills', [123]).valid, false);
  assert.equal(
    validateProfileStringArray(
      'technical_skills',
      Array.from({ length: PROFILE_ARRAY_MAX_ITEMS + 1 }, (_, i) => `Skill ${i}`)
    ).valid,
    false
  );
  assert.equal(
    validateProfileStringArray('languages', ['x'.repeat(PROFILE_ARRAY_MAX_ITEM_LENGTH + 1)]).valid,
    false
  );
  assert.equal(
    validateProfileStringArray(
      'technical_skills',
      Array.from({ length: PROFILE_ARRAY_MAX_ITEMS }, (_, i) => `Skill ${i}`)
    ).valid,
    true
  );

  // Runtime enum checks
  assert.equal(
    validateGraduateProfilePayload({ qualification_level: 'Fake Degree' }).valid,
    false
  );
  assert.equal(
    validateGraduateProfilePayload({ transcript_status: 'Fake Transcript' }).valid,
    false
  );
  assert.equal(
    validateGraduateProfilePayload({ employment_status: 'Fake Status' }).valid,
    false
  );
  assert.equal(
    validateGraduateProfilePayload({ availability: 'Sometime Next Decade' }).valid,
    false
  );
  assert.equal(
    validateGraduateProfilePayload({ experience_years: '99 years' }).valid,
    false
  );

  // Legacy value preservation on partial / unrelated updates
  const legacyExisting = makeSampleGraduate({
    availability: 'Available after June 2027',
    career_summary: 'L'.repeat(1200),
    graduation_year: 1975,
  });

  // Unchanged legacy values pass when updating unrelated field
  assert.equal(
    validateGraduateProfilePayload(
      {
        availability: 'Available after June 2027',
        career_summary: 'L'.repeat(1200),
        graduation_year: 1975,
        phone: '013-9998888',
      },
      legacyExisting
    ).valid,
    true
  );

  // Changing legacy availability to another invalid string fails
  assert.equal(
    validateGraduateProfilePayload(
      { availability: 'Another Invalid Custom Value' },
      legacyExisting
    ).valid,
    false
  );

  // Changing legacy availability to a valid standard option succeeds
  assert.equal(
    validateGraduateProfilePayload({ availability: 'Immediate' }, legacyExisting).valid,
    true
  );
});

test('Step 5C.1: canReceiveReferral rejects placeholder LOI values even when marked verified', () => {
  for (const placeholder of ['', '   ', 'AUTO', 'TBD', 'N/A', 'none', 'test', 'FAKE', 'placeholder', '123']) {
    assert.equal(
      canReceiveReferral({
        verification_status: 'verified',
        background_checked: true,
        loi_reference: placeholder,
      }),
      false,
      `Expected placeholder LOI "${placeholder}" to be rejected`
    );
  }
  assert.equal(
    canReceiveReferral({
      verification_status: 'verified',
      background_checked: false,
      loi_reference: 'UMS-CEDeC-LOI-2026-099',
    }),
    false
  );
  assert.equal(
    canReceiveReferral({
      verification_status: 'verified',
      background_checked: true,
      loi_reference: 'UMS-CEDeC-LOI-2026-099',
    }),
    true
  );
});

test('Step 5C.1: maskGraduateForEmployerPreview enforces explicit allowlist, scrubs free-text contacts, and drops sentinel/extended/private fields', () => {
  const dirtyRecord = {
    ...makeSampleGraduate({
      employer_preview_consent: true,
      fyp_title: 'Solar Monitoring — email me at secret@gmail.com or +6012-3456789 via https://evil.example.com',
      preferred_field: 'Power Systems (contact: www.mycv.my / hidden@ums.edu.my)',
      technical_skills: ['Python', 'Reach 013-8824190'],
      certifications: ['AWS https://aws.example.com/cert'],
    }),
    cgpa: 3.94,
    cgpa_scale: 4.0,
    linkedin_url: 'https://linkedin.com/in/sentinel',
    github_url: 'https://github.com/sentinel',
    current_location: 'Penampang, Sabah',
    headline: 'Engineer — call 019-1112222 or mail me@domain.my',
    professional_references: [{ id: 'ref-1', name: 'Dr. Secret' }],
    profile_photo_path: 'graduates/grad-1/photo.webp',
    resume_preferences: { template: 'classic' },
    future_unknown_column: 'SENTINEL_FUTURE_VALUE',
  } as GraduateProfile & Record<string, unknown>;

  const masked = maskGraduateForEmployerPreview(dirtyRecord);
  assert.ok(masked);
  assert.equal(masked.is_masked_preview, true);
  assert.match(masked.full_name, /^Candidate #[0-9A-F]{6}$/);
  assert.match(masked.id, /^preview-[0-9a-f]{16}$/);
  assert.equal(masked.portfolio_url, '');
  assert.equal(masked.email, '');
  assert.equal(masked.phone, '');

  // Embedded contact info must be scrubbed from permitted free-text fields
  const serialized = JSON.stringify(masked);
  assert.equal(serialized.includes('secret@gmail.com'), false);
  assert.equal(serialized.includes('6012-3456789'), false);
  assert.equal(serialized.includes('https://evil.example.com'), false);
  assert.equal(serialized.includes('www.mycv.my'), false);
  assert.equal(serialized.includes('hidden@ums.edu.my'), false);
  assert.equal(serialized.includes('013-8824190'), false);
  assert.equal(serialized.includes('019-1112222'), false);
  assert.equal(serialized.includes('me@domain.my'), false);

  // Omitted fields must NOT exist on the masked preview DTO
  for (const forbiddenKey of [
    'user_id',
    'account_consent',
    'career_summary',
    'fyp_summary',
    'internship_org',
    'internship_role',
    'internship_summary',
    'cgpa',
    'cgpa_scale',
    'linkedin_url',
    'github_url',
    'current_location',
    'professional_references',
    'profile_photo_path',
    'resume_preferences',
    'future_unknown_column',
  ]) {
    assert.equal(forbiddenKey in masked, false, `Unexpected key "${forbiddenKey}" leaked into masked preview`);
  }
});

test('Step 5C.1: sanitizeCsvCell neutralizes leading =, +, -, @, tab, CR, and whitespace-prefixed formulas while preserving CSV quoting', () => {
  assert.equal(sanitizeCsvCell('=1+1'), `'=1+1`);
  assert.equal(sanitizeCsvCell('+2+3'), `'+2+3`);
  assert.equal(sanitizeCsvCell('-cmd'), `'-cmd`);
  assert.equal(sanitizeCsvCell('@SUM(A1:A5)'), `'@SUM(A1:A5)`);
  assert.equal(sanitizeCsvCell('\t=CMD()'), `'=CMD()`);
  assert.equal(sanitizeCsvCell('\tHello'), `'Hello`);
  assert.equal(sanitizeCsvCell('\r=CMD()'), `'=CMD()`);
  assert.equal(sanitizeCsvCell('   =HYPERLINK("https://evil.test")'), `"'=HYPERLINK(""https://evil.test"")"`);
  assert.equal(sanitizeCsvCell('  +123'), `'+123`);
  assert.equal(sanitizeCsvCell('  -123'), `'-123`);
  assert.equal(sanitizeCsvCell('  @evil'), `'@evil`);
  // Commas and quotes remain RFC 4180 escaped
  assert.equal(sanitizeCsvCell('Kota Kinabalu, "Sabah"'), `"Kota Kinabalu, ""Sabah"""`);

  // Original record is never mutated during CSV export
  const original = makeSampleGraduate({ full_name: '  =IMPORTXML("http://evil")', programme: 'CS, "Honours"' });
  const beforeName = original.full_name;
  const csv = buildDeduplicatedGraduatesCsv([original]);
  assert.equal(original.full_name, beforeName);
  assert.equal(csv.includes(`"'=IMPORTXML(""http://evil"")"`), true);
  assert.equal(csv.includes(`"CS, ""Honours"""`), true);
});

test('Step 5C.1a (SEC-5C-001): scrubContactInfoFromText, maskEmail, and maskPhone redact realistic contact patterns without corrupting legitimate academic/technical text', () => {
  // maskEmail edge cases (short local parts, malformed inputs, subdomains)
  assert.equal(maskEmail('a@example.invalid'), '***@example.invalid');
  assert.equal(maskEmail('ab@example.invalid'), 'a***@example.invalid');
  assert.equal(maskEmail('aisyah.stem@student.ums.edu.my'), 'ai***@student.ums.edu.my');
  assert.equal(maskEmail('not-an-email'), 'Hidden until career centre referral');
  assert.equal(maskEmail('a@b@c.com'), 'Hidden until career centre referral');
  assert.equal(maskEmail('bad@nodot'), 'Hidden until career centre referral');
  assert.equal(maskEmail('bad@foo..bar'), 'Hidden until career centre referral');
  assert.equal(maskEmail(''), 'Hidden until career centre referral');

  // maskPhone edge cases (short/malformed numbers never leak; valid mobile/landline/intl mask cleanly)
  assert.equal(maskPhone(''), 'Hidden until career centre referral');
  assert.equal(maskPhone('0123'), 'Hidden until career centre referral');
  assert.equal(maskPhone('123456'), 'Hidden until career centre referral');
  assert.equal(maskPhone('013-8824190'), '013-***-****');
  assert.equal(maskPhone('(088) 320-000'), '088-***-****');
  assert.equal(maskPhone('+60 13-882 4190'), '+601-***-****');

  // scrubContactInfoFromText covers emails, mailto, tel, Malaysian mobile/landline, international, parenthesised, and web/social links
  const contactSamples = [
    'Email sentinel@example.invalid now',
    'Reach mailto:sentinel@example.invalid directly',
    'Call tel:+60138824190 asap',
    'Mobile 013-8824190 or 011 1234 5678',
    'Office 088-320000 or (088) 320-000 or +60 3-2145 6789',
    'Intl +65 9123 4567 and +1 (415) 555-0199 and 0060 19 876 5432',
    'Links https://sentinel.example.invalid/cv and www.sentinel-cv.my',
    'Social linkedin.com/in/sentinel-user github.com/sentinel wa.me/60138824190 mycv.my',
  ];
  for (const sample of contactSamples) {
    const scrubbed = scrubContactInfoFromText(sample);
    assert.equal(scrubbed.includes('sentinel@example.invalid'), false, `Email leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('013-8824190'), false, `MY mobile leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('011 1234 5678'), false, `MY 011 mobile leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('088-320000'), false, `MY landline leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('320-000'), false, `Parenthesised landline leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('2145 6789'), false, `KL landline leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('9123 4567'), false, `SG phone leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('555-0199'), false, `US phone leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('876 5432'), false, `0060 phone leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('sentinel.example.invalid'), false, `HTTP URL leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('sentinel-cv.my'), false, `WWW URL leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('linkedin.com'), false, `LinkedIn URL leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('github.com'), false, `GitHub URL leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('wa.me'), false, `WhatsApp link leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('mycv.my'), false, `Bare domain leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('mailto:'), false, `mailto leaked in: ${scrubbed}`);
    assert.equal(scrubbed.includes('tel:'), false, `tel leaked in: ${scrubbed}`);
  }

  // Legitimate graduate values MUST remain intact without false-positive redaction
  const legitimateValues = [
    'Aisyah Binti Rahman',
    'Universiti Malaysia Sabah (UMS)',
    'Faculty of Engineering',
    'Software Engineering',
    'Node.js',
    'ASP.NET',
    'Next.js',
    'B.Com',
    '2026',
    '2025-2026',
    'ISO 9001:2015',
    'RM 3000',
    'CGPA 3.85',
    'Kota Kinabalu',
    'KKIP (Kota Kinabalu Industrial Park)',
    'Bahasa Melayu',
    'English',
    '01/05/2026',
  ];
  for (const val of legitimateValues) {
    assert.equal(scrubContactInfoFromText(val), val, `Legitimate text was corrupted: ${val}`);
  }
});

test('Step 5C.1a (SEC-5C-001 & SEC-5C-004): maskGraduateForEmployerPreview sanitises EVERY user-controlled field, validates enums, omits inactive extended fields, enforces fail-closed consent, and preserves stored object', () => {
  const sentinelProfile = {
    ...makeSampleGraduate({
      full_name: 'Aisyah Binti Rahman (sentinel@example.invalid)',
      institution: 'UMS — call 088-320000',
      faculty: 'Engineering https://faculty.example.invalid',
      programme: 'Software Engineering (wa.me/60138824190)',
      qualification_level: 'InvalidInjectedQualification sentinel@example.invalid' as any,
      transcript_status: 'InvalidTranscript 013-8824190' as any,
      employment_status: 'InvalidStatus www.evil.example.invalid' as any,
      technical_skills: ['Node.js', 'ASP.NET', 'Contact mailto:sentinel@example.invalid'],
      practical_skills: ['Calibration (088) 320-000'],
      soft_skills: ['Leadership linkedin.com/in/sentinel'],
      fyp_title: 'Solar IoT 2026 tel:+60138824190',
      certifications: ['ISO 9001', 'Cert mycv.my'],
      preferred_field: 'Power Systems +65 9123 4567',
      preferred_location: 'Contact sentinel@example.invalid in Kota Kinabalu',
      availability: 'Call +1 (415) 555-0199 after June',
      experience_years: '2 years github.com/sentinel-dev',
      languages: ['Bahasa Melayu', 'English, sentinel@example.invalid'],
      account_consent: true,
      employer_preview_consent: true,
    }),
    academic_stage: 'fresh_graduate',
    opportunity_preference: 'full_time',
    headline: 'Engineer sentinel@example.invalid',
  } as GraduateProfile & Record<string, unknown>;

  const originalLocation = sentinelProfile.preferred_location;
  const originalLanguages = [...sentinelProfile.languages];

  const masked = maskGraduateForEmployerPreview(sentinelProfile);
  assert.ok(masked);

  // Original DB object must NEVER be mutated
  assert.equal(sentinelProfile.preferred_location, originalLocation);
  assert.deepEqual(sentinelProfile.languages, originalLanguages);

  // Zero sentinel contact details anywhere in serialized preview
  const json = JSON.stringify(masked);
  for (const leaked of [
    'sentinel@example.invalid',
    '088-320000',
    '320-000',
    'faculty.example.invalid',
    'wa.me/60138824190',
    '013-8824190',
    'evil.example.invalid',
    'linkedin.com/in/sentinel',
    'tel:+60138824190',
    'mycv.my',
    '9123 4567',
    '555-0199',
    'github.com/sentinel-dev',
  ]) {
    assert.equal(json.includes(leaked), false, `Sentinel "${leaked}" leaked in masked preview: ${json}`);
  }

  // Invalid enums become conservative empty string
  assert.equal(masked.qualification_level, '');
  assert.equal(masked.transcript_status, '');
  assert.equal(masked.employment_status, '');

  // Inactive extended fields MUST NOT be exposed on masked previews in Step 5C.1a
  assert.equal('academic_stage' in (masked as unknown as Record<string, unknown>), false);
  assert.equal('opportunity_preference' in (masked as unknown as Record<string, unknown>), false);
  assert.equal('headline' in (masked as unknown as Record<string, unknown>), false);

  // Candidate identity is replaced with opaque alias/ID; legitimate non-identifying fields remain readable
  assert.match(masked.full_name, /^Candidate #[0-9A-F]{6}$/);
  assert.match(masked.id, /^preview-[0-9a-f]{16}$/);
  assert.equal(masked.full_name.toLowerCase().includes('aisyah'), false);
  assert.equal(masked.email, '');
  assert.equal(masked.phone, '');
  assert.equal(masked.preferred_location.includes('Kota Kinabalu'), true);
  assert.equal(masked.technical_skills.includes('Node.js'), true);
  assert.equal(masked.technical_skills.includes('ASP.NET'), true);
  assert.equal(masked.fyp_title.includes('2026'), true);
  assert.equal(masked.certifications.includes('ISO 9001'), true);
  assert.equal(masked.languages.includes('Bahasa Melayu'), true);

  // SEC-5C-004: fail-closed consent enforcement (all 4 combinations + non-Boolean)
  assert.equal(
    maskGraduateForEmployerPreview(makeSampleGraduate({ account_consent: false, employer_preview_consent: true })),
    null
  );
  assert.equal(
    maskGraduateForEmployerPreview(makeSampleGraduate({ account_consent: true, employer_preview_consent: false })),
    null
  );
  assert.equal(
    maskGraduateForEmployerPreview(makeSampleGraduate({ account_consent: false, employer_preview_consent: false })),
    null
  );
  assert.equal(
    maskGraduateForEmployerPreview({
      ...makeSampleGraduate({ account_consent: true }),
      employer_preview_consent: 'true' as unknown as boolean,
    }),
    null
  );
  assert.equal(
    maskGraduateForEmployerPreview({
      ...makeSampleGraduate({ employer_preview_consent: true }),
      account_consent: 'true' as unknown as boolean,
    }),
    null
  );
});





