import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeduplicatedGraduatesCsv,
  calculateProfileCompletion,
  canReceiveReferral,
  computeAnalytics,
  containsSensitiveIdData,
  getFirstName,
  getProfileChecklist,
  maskGraduateForEmployerPreview,
  sanitizeCsvCell,
  validateCompanyVerificationInput,
  validatePortfolioUrl,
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
