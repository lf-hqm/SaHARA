import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACADEMIC_STAGE_LABELS,
  ACADEMIC_STAGE_VALUES,
  ADDITIONAL_CONSENT_OR_REFERRAL_FIELDS,
  CURRENT_RESUME_PREFERENCES_VERSION,
  MAX_EXTENDED_PROFILE_PAYLOAD_BYTES,
  OPPORTUNITY_PREFERENCE_LABELS,
  OPPORTUNITY_PREFERENCE_VALUES,
  PRIVATE_ONLY_FIELD_NAMES,
  RESUME_SECTION_IDS,
  RESUME_TEMPLATE_IDS,
  STRUCTURED_ARRAY_LIMITS,
  type ExtendedGraduateProfile,
  type GraduatePrivateProfile,
} from './profileContracts.ts';
import {
  getDefaultResumePreferences,
  normalizeProfileForResume,
  normalizeResumePreferences,
  projectPrivateProfileForOwner,
  projectProfileForRole,
  redactStructuredFieldsForEmployerMasked,
  validateAcademicStage,
  validateActivitiesAwards,
  validateAdditionalEducation,
  validateCgpaPair,
  validateDetailedCertifications,
  validateExtendedProfileFieldsPayload,
  validateOpportunityPreference,
  validateOtherLinks,
  validatePrivateProfileMutationPayload,
  validateProfessionalReferences,
  validateProfilePhotoPath,
  validateProjects,
  validateResumePreferences,
  validateWorkExperiences,
  validateYearMonth,
} from './profileFoundation.ts';
import { RESUME_TEMPLATE_DEFAULTS } from './resumeTemplateDefaults.ts';
import {
  calculateProfileCompletion,
  GRADUATION_YEAR_OPTIONS,
  PROFILE_ARRAY_FIELDS,
  validateGraduateProfilePayload,
} from './logic.ts';
import type { GraduateProfile } from './types.ts';

function createLegacySampleProfile(overrides: Partial<GraduateProfile> = {}): GraduateProfile {
  return {
    id: 'grad-aisyah',
    user_id: 'user-grad-aisyah',
    full_name: 'Aisyah Binti Rahman',
    email: 'aisyah.stem@gmail.com',
    phone: '013-8824190',
    institution: 'Universiti Malaysia Sabah (UMS)',
    faculty: 'Faculty of Computing & Informatics',
    qualification_level: 'Bachelor Degree',
    programme: 'Software Engineering',
    graduation_year: 2026,
    transcript_status: 'Temporary / Provisional Transcript',
    technical_skills: ['JavaScript', 'Python', 'SQL'],
    practical_skills: ['System Testing & QA'],
    soft_skills: ['Team Collaboration'],
    fyp_title: 'Smart Solar Panel Fault Alert Web Platform',
    fyp_summary: 'Monitors inverter output anomalies for Sabah maintenance teams.',
    fyp_not_applicable: false,
    internship_org: 'Sabah Digital Innovation Hub',
    internship_role: 'Web Application Intern',
    internship_summary: 'Built reporting views and assisted with PostgreSQL tasks.',
    internship_not_applicable: false,
    certifications: ['AWS Cloud Practitioner Essentials', 'OSHA Safety Induction'],
    employment_status: 'Looking for STEM/TVET Job',
    employment_status_updated_at: '2026-12-01T02:30:00.000Z',
    preferred_field: 'Software Engineering',
    preferred_location: 'Kota Kinabalu',
    availability: 'Immediate',
    experience_years: 'Less than 1 year (Internship)',
    expected_salary_rm: 3200,
    languages: ['Bahasa Melayu', 'English'],
    portfolio_url: 'https://github.com/aisyah-sabah',
    career_summary: 'Final-year software engineering graduate focused on web systems.',
    account_consent: true,
    employer_preview_consent: true,
    completion_score: 100,
    updated_at: '2026-12-01T02:30:00.000Z',
    ...overrides,
  };
}

test('Step 5B.2: Academic stages and opportunity preferences validate stable IDs, bilingual labels, nullability, and reject invalid enums', () => {
  for (const stage of ACADEMIC_STAGE_VALUES) {
    const res = validateAcademicStage(stage);
    assert.equal(res.valid, true);
    assert.equal(res.value, stage);
    assert.ok(ACADEMIC_STAGE_LABELS[stage].en.length > 0);
    assert.ok(ACADEMIC_STAGE_LABELS[stage].bm.length > 0);
  }
  assert.equal(validateAcademicStage(null).value, null);
  assert.equal(validateAcademicStage('').value, null);
  assert.equal(validateAcademicStage('Pelajar Aktif').valid, false);
  assert.equal(validateAcademicStage('student_role').valid, false);

  for (const pref of OPPORTUNITY_PREFERENCE_VALUES) {
    const res = validateOpportunityPreference(pref);
    assert.equal(res.valid, true);
    assert.equal(res.value, pref);
    assert.ok(OPPORTUNITY_PREFERENCE_LABELS[pref].en.length > 0);
    assert.ok(OPPORTUNITY_PREFERENCE_LABELS[pref].bm.length > 0);
  }
  assert.equal(validateOpportunityPreference(null).value, null);
  assert.equal(validateOpportunityPreference('full-time-now').valid, false);
});

test('Step 5B.2: Optional academic dates (YYYY-MM) and CGPA/grading scale consistency', () => {
  assert.deepEqual(validateYearMonth(null, 'expected_graduation_month', 'Expected graduation', false), {
    valid: true,
    value: null,
  });
  assert.equal(validateYearMonth('2027-06', 'expected_graduation_month', 'Expected graduation', false).valid, true);
  assert.equal(validateYearMonth('2027-06-01', 'expected_graduation_month', 'Expected graduation', false).valid, false);
  assert.equal(validateYearMonth('2027-13', 'expected_graduation_month', 'Expected graduation', false).valid, false);
  assert.equal(validateYearMonth('1979-12', 'expected_graduation_month', 'Expected graduation', false).valid, false);
  assert.equal(validateYearMonth('2036-01', 'expected_graduation_month', 'Expected graduation', false).valid, false);

  // CGPA and grading scale pair rules
  assert.deepEqual(validateCgpaPair(null, null), {
    valid: true,
    value: { cgpa: null, cgpa_scale: null },
  });
  assert.deepEqual(validateCgpaPair(3.75, 4.0), {
    valid: true,
    value: { cgpa: 3.75, cgpa_scale: 4 },
  });
  assert.deepEqual(validateCgpaPair(88.5, 100), {
    valid: true,
    value: { cgpa: 88.5, cgpa_scale: 100 },
  });
  assert.equal(validateCgpaPair(4.1, 4.0).valid, false);
  assert.equal(validateCgpaPair(-0.5, 4.0).valid, false);
  assert.equal(validateCgpaPair(3.5, null).valid, false);
  assert.equal(validateCgpaPair(null, 4.0).valid, false);
  assert.equal(validateCgpaPair(3.5, 0).valid, false);
});

test('Step 5B.2: Structured education, work experience, internship dates, projects, activities/awards, and detailed certifications validation', () => {
  const eduRes = validateAdditionalEducation([
    {
      id: 'edu-1',
      institution: 'Politeknik Kota Kinabalu',
      qualification: 'Diploma',
      programme: 'Electrical Engineering',
      start_month: '2021-07',
      end_month: '2024-05',
      is_current: false,
      cgpa: 3.68,
      cgpa_scale: 4.0,
      relevant_coursework: ['Power Electronics', 'PLC Control'],
      academic_honours: 'Dean List Award',
    },
  ]);
  assert.equal(eduRes.valid, true);
  assert.equal(eduRes.value?.length, 1);

  // Education chronological order violation
  assert.equal(
    validateAdditionalEducation([
      {
        id: 'edu-bad',
        institution: 'UMS',
        qualification: 'Bachelor',
        programme: 'CS',
        start_month: '2025-09',
        end_month: '2024-01',
        is_current: false,
      },
    ]).valid,
    false
  );

  // Work experience including active internship (is_current: true requires end_month: null)
  const expRes = validateWorkExperiences([
    {
      id: 'exp-intern-1',
      organisation: 'Kibing Solar New Materials (Sabah) Sdn Bhd',
      position: 'Process Engineering Intern',
      experience_type: 'internship',
      location: 'KKIP, Sabah',
      start_month: '2026-06',
      end_month: null,
      is_current: true,
      description: 'Supporting solar glass furnace instrumentation checks.',
      highlights: ['Reduced calibration checklist time by 15%'],
    },
  ]);
  assert.equal(expRes.valid, true);

  // Completed internship without end_month rejected; current internship with end_month rejected; reversed dates rejected
  assert.equal(
    validateWorkExperiences([
      {
        id: 'exp-bad-1',
        organisation: 'Org',
        position: 'Intern',
        experience_type: 'internship',
        start_month: '2026-06',
        end_month: null,
        is_current: false,
      },
    ]).valid,
    false
  );
  assert.equal(
    validateWorkExperiences([
      {
        id: 'exp-bad-2',
        organisation: 'Org',
        position: 'Intern',
        experience_type: 'internship',
        start_month: '2026-06',
        end_month: '2026-09',
        is_current: true,
      },
    ]).valid,
    false
  );
  assert.equal(
    validateWorkExperiences([
      {
        id: 'exp-bad-3',
        organisation: 'Org',
        position: 'Engineer',
        experience_type: 'full_time',
        start_month: '2026-06',
        end_month: '2025-12',
        is_current: false,
      },
    ]).valid,
    false
  );

  // Projects
  const projRes = validateProjects([
    {
      id: 'proj-1',
      title: 'Smart Solar Panel Fault Alert Web Platform',
      role: 'Lead Developer',
      category: 'fyp',
      start_month: '2025-10',
      end_month: '2026-06',
      is_ongoing: false,
      description: 'Real-time inverter fault alert system.',
      technologies: ['TypeScript', 'React', 'PostgreSQL'],
      url: 'https://github.com/aisyah-sabah/solar-alert',
      highlights: ['Winner of Faculty Innovation Showcase'],
    },
  ]);
  assert.equal(projRes.valid, true);

  // Activities & awards
  const actRes = validateActivitiesAwards([
    {
      id: 'act-1',
      title: 'UMS Robotics Club',
      category: 'leadership',
      organisation: 'Universiti Malaysia Sabah',
      role: 'Vice President',
      start_month: '2024-09',
      end_month: '2025-08',
      is_ongoing: false,
      description: 'Coordinated STEM outreach for Sabah secondary schools.',
      achievement: 'Trained 120 students in microcontroller basics',
    },
  ]);
  assert.equal(actRes.valid, true);

  // Detailed certifications
  const certRes = validateDetailedCertifications([
    {
      id: 'cert-1',
      name: 'AWS Certified Cloud Practitioner',
      issuer: 'Amazon Web Services',
      issue_month: '2026-01',
      expiry_month: '2029-01',
      credential_id: 'AWS-CP-2026-991',
      credential_url: 'https://aws.amazon.com/verification',
    },
  ]);
  assert.equal(certRes.valid, true);
  assert.equal(
    validateDetailedCertifications([
      {
        id: 'cert-bad-expiry',
        name: 'Cert',
        issuer: 'Issuer',
        issue_month: '2026-06',
        expiry_month: '2025-06',
      },
    ]).valid,
    false
  );
});

test('Step 5B.2: Unsafe URLs, excessive array lengths, unexpected nested keys, duplicate IDs, sensitive IDs, and aggregate payload budget are strictly rejected', () => {
  // Unsafe URLs across linkedin, github, other_links, projects, certifications
  assert.equal(validateExtendedProfileFieldsPayload({ linkedin_url: 'javascript:alert(1)' }).valid, false);
  assert.equal(validateExtendedProfileFieldsPayload({ github_url: 'data:text/html,<script>' }).valid, false);
  assert.equal(
    validateOtherLinks([{ id: 'l-1', label: 'Portfolio', url: 'vbscript:msgbox(1)' }]).valid,
    false
  );

  // Excessive array lengths (other_links > 3, additional_education > 5, projects > 15, references > 3)
  assert.equal(
    validateOtherLinks(
      Array.from({ length: STRUCTURED_ARRAY_LIMITS.other_links + 1 }, (_, i) => ({
        id: `link-${i}`,
        label: `Link ${i}`,
        url: `https://example.com/${i}`,
      }))
    ).valid,
    false
  );
  assert.equal(
    validateAdditionalEducation(
      Array.from({ length: STRUCTURED_ARRAY_LIMITS.additional_education + 1 }, (_, i) => ({
        id: `edu-${i}`,
        institution: 'UMS',
        qualification: 'Degree',
        programme: 'CS',
        start_month: '2022-01',
        end_month: '2025-01',
        is_current: false,
      }))
    ).valid,
    false
  );

  // Unexpected top-level & nested keys rejected (no mass assignment / unknown schema drift)
  assert.equal(
    validateExtendedProfileFieldsPayload({ unknown_column: 'hack' }).valid,
    false
  );
  assert.equal(
    validateProjects([
      {
        id: 'p-1',
        title: 'Project',
        category: 'academic',
        injected_key: 'bad',
      },
    ]).valid,
    false
  );

  // Duplicate entry IDs rejected
  assert.equal(
    validateProjects([
      { id: 'dup-1', title: 'Project A', category: 'academic' },
      { id: 'dup-1', title: 'Project B', category: 'personal' },
    ]).valid,
    false
  );

  // Sensitive MyKad / IC number blocked in nested structured fields
  assert.equal(
    validateExtendedProfileFieldsPayload({
      headline: 'Engineer 990101-12-5432 Sabah',
    }).valid,
    false
  );

  // Aggregate payload size ceiling enforced (well below 512 KB global Express cap)
  const oversizedPayload = {
    projects: Array.from({ length: 15 }, (_, i) => ({
      id: `p-${i}`,
      title: `Project ${i}`,
      category: 'industry',
      description: 'A'.repeat(12000),
    })),
  };
  assert.ok(JSON.stringify(oversizedPayload).length > MAX_EXTENDED_PROFILE_PAYLOAD_BYTES);
  const sizeRes = validateExtendedProfileFieldsPayload(oversizedPayload);
  assert.equal(sizeRes.valid, false);
  assert.ok(sizeRes.error?.includes('maximum allowed payload size'));

  // Zero silent truncation: headline of 121 chars rejected rather than silently cut to 120
  assert.equal(
    validateExtendedProfileFieldsPayload({ headline: 'X'.repeat(121) }).valid,
    false
  );
});

test('Step 5B.2: Professional reference consent attestation, private photo path safety, and client photo-path mutation lock', () => {
  // Valid reference with explicit consent_attested: true and optional contact info
  const refOk = validateProfessionalReferences([
    {
      id: 'ref-1',
      name: 'Dr. Faridah Hassan',
      position: 'Senior Lecturer',
      organisation: 'Universiti Malaysia Sabah (UMS)',
      relationship: 'FYP Supervisor',
      email: 'faridah@ums.edu.my',
      phone: '',
      consent_attested: true,
      consent_attested_at: '2026-12-19T08:00:00.000Z',
    },
  ]);
  assert.equal(refOk.valid, true);

  // Missing or false consent attestation rejected
  assert.equal(
    validateProfessionalReferences([
      {
        id: 'ref-no-consent',
        name: 'Dr. Faridah Hassan',
        position: 'Senior Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        consent_attested: false,
      },
    ]).valid,
    false
  );

  // Max 3 references enforced
  assert.equal(
    validateProfessionalReferences(
      Array.from({ length: 4 }, (_, i) => ({
        id: `ref-${i}`,
        name: `Referee ${i}`,
        position: 'Manager',
        organisation: 'Company',
        relationship: 'Supervisor',
        consent_attested: true,
      }))
    ).valid,
    false
  );

  // MyKad blocked inside reference records
  assert.equal(
    validateProfessionalReferences([
      {
        id: 'ref-ic',
        name: 'Dr. Test 850202-12-1234',
        position: 'Manager',
        organisation: 'Company',
        relationship: 'Supervisor',
        consent_attested: true,
      },
    ]).valid,
    false
  );

  // Private photo path contract: allows only server-controlled internal relative object keys
  assert.equal(validateProfilePhotoPath(null).valid, true);
  assert.equal(validateProfilePhotoPath('graduates/grad-aisyah/avatar-01.webp').valid, true);
  assert.equal(validateProfilePhotoPath('graduates/grad-aisyah/avatar-01.jpg').valid, true);
  assert.equal(validateProfilePhotoPath('https://example.com/photo.jpg').valid, false);
  assert.equal(validateProfilePhotoPath('data:image/png;base64,iVBORw0KGgo=').valid, false);
  assert.equal(validateProfilePhotoPath('graduates/grad-aisyah/vector.svg').valid, false);
  assert.equal(validateProfilePhotoPath('graduates/../other/avatar.jpg').valid, false);
  assert.equal(validateProfilePhotoPath('/etc/passwd.jpg').valid, false);
  assert.equal(validateProfilePhotoPath('C:\\Users\\photo.png').valid, false);

  // Client private profile mutation payload must NOT allow arbitrary profile_photo_path overrides
  assert.equal(
    validatePrivateProfileMutationPayload({
      profile_photo_path: 'graduates/grad-other/stolen.jpg',
    }).valid,
    false
  );
});

test('Step 5B.2: Resume preferences defaults, ATS-Friendly defaults, strict allowlists, and future schema resilience', () => {
  const atsDefaults = getDefaultResumePreferences('ats_friendly');
  assert.equal(atsDefaults.schema_version, CURRENT_RESUME_PREFERENCES_VERSION);
  assert.equal(atsDefaults.page_size, 'A4');
  assert.equal(atsDefaults.layout, 'single_column');
  assert.equal(atsDefaults.show_photo, false);
  assert.equal(atsDefaults.reference_display_mode, 'upon_request');
  assert.equal(atsDefaults.language, 'en');
  assert.deepEqual(atsDefaults.section_order, [...RESUME_TEMPLATE_DEFAULTS.ats_friendly.defaultSectionOrder]);

  // All 8 template IDs accepted
  for (const tpl of RESUME_TEMPLATE_IDS) {
    const res = validateResumePreferences({ template_id: tpl, page_size: 'Letter', language: 'bm' });
    assert.equal(res.valid, true);
    assert.equal(res.value?.template_id, tpl);
    assert.equal(res.value?.page_size, 'Letter');
    assert.equal(res.value?.language, 'bm');
  }

  // Invalid templates, arbitrary CSS/HTML injection, duplicate/unknown sections rejected
  assert.equal(validateResumePreferences({ template_id: 'custom_html' }).valid, false);
  assert.equal(validateResumePreferences({ color_theme: 'red; background:url(x)' }).valid, false);
  assert.equal(validateResumePreferences({ font_preset: '<script>alert(1)</script>' }).valid, false);
  assert.equal(validateResumePreferences({ custom_css: 'body{display:none}' }).valid, false);
  assert.equal(validateResumePreferences({ section_order: ['education', 'education'] }).valid, false);
  assert.equal(validateResumePreferences({ section_order: ['unknown_section'] }).valid, false);

  // Future schema version with unknown future keys normalises safely without throwing
  const futureNormalized = normalizeResumePreferences({
    schema_version: 2,
    template_id: 'stem_technical',
    language: 'bm',
    future_v2_setting: 'compact_header',
  });
  assert.equal(futureNormalized.schema_version, 2);
  assert.equal(futureNormalized.template_id, 'stem_technical');
  assert.equal(futureNormalized.language, 'bm');
  assert.equal(futureNormalized.page_size, 'A4');

  // Missing or null preferences normalise safely to defaults
  assert.deepEqual(normalizeResumePreferences(null), getDefaultResumePreferences());
  assert.deepEqual(normalizeResumePreferences(undefined), getDefaultResumePreferences());
});

test('Step 5B.2: Legacy profile normalisation preserves FYP/internship/certifications and avoids duplication when structured equivalents exist', () => {
  // 1. Pure legacy profile missing all Step 5B.2 fields
  const legacyProfile = createLegacySampleProfile();
  const normalizedLegacy = normalizeProfileForResume(legacyProfile, null);

  assert.equal(normalizedLegacy.education.length, 1);
  assert.equal(normalizedLegacy.education[0].source, 'primary_legacy');
  assert.equal(normalizedLegacy.projects.length, 1);
  assert.equal(normalizedLegacy.projects[0].id, 'legacy-fyp');
  assert.equal(normalizedLegacy.work_experiences.length, 1);
  assert.equal(normalizedLegacy.work_experiences[0].id, 'legacy-internship');
  assert.equal(normalizedLegacy.certifications.length, 2);
  assert.equal(normalizedLegacy.references.length, 0);
  assert.equal(normalizedLegacy.profile_photo_path, null);
  assert.equal(normalizedLegacy.resume_preferences.reference_display_mode, 'upon_request');

  // 2. Extended profile with matching structured FYP, matching structured internship, additional education, and detailed certification
  const extendedProfile: ExtendedGraduateProfile = {
    ...legacyProfile,
    academic_stage: 'final_year_student',
    opportunity_preference: 'full_time',
    expected_graduation_month: '2026-11',
    cgpa: 3.72,
    cgpa_scale: 4.0,
    additional_education: [
      {
        id: 'edu-add-1',
        institution: 'Kolej Matrikulasi Labuan',
        qualification: 'Matriculation Certificate',
        programme: 'Science Module I',
        start_month: '2021-07',
        end_month: '2022-05',
        is_current: false,
        cgpa: 3.9,
        cgpa_scale: 4.0,
        relevant_coursework: ['Computer Science'],
        academic_honours: 'First Class',
      },
    ],
    work_experiences: [
      {
        id: 'exp-1',
        organisation: 'Sabah Digital Innovation Hub',
        position: 'Web Application Intern',
        experience_type: 'internship',
        location: 'Kota Kinabalu',
        start_month: '2025-07',
        end_month: '2025-10',
        is_current: false,
        description: 'Structured description.',
        highlights: ['Shipped 3 dashboards'],
      },
    ],
    projects: [
      {
        id: 'proj-fyp',
        title: 'Smart Solar Panel Fault Alert Web Platform',
        role: 'Full-Stack Developer',
        category: 'fyp',
        start_month: '2025-10',
        end_month: '2026-06',
        is_ongoing: false,
        description: 'Structured FYP entry.',
        technologies: ['React', 'PostgreSQL'],
        url: 'https://github.com/aisyah-sabah/solar-alert',
        highlights: [],
      },
    ],
    detailed_certifications: [
      {
        id: 'dcert-1',
        name: 'AWS Cloud Practitioner Essentials',
        issuer: 'AWS Training',
        issue_month: '2026-02',
        expiry_month: null,
        credential_id: 'AWS-001',
        credential_url: '',
      },
    ],
  };

  const normalizedExtended = normalizeProfileForResume(extendedProfile, null);
  // Primary + additional education combined
  assert.equal(normalizedExtended.education.length, 2);
  // Legacy internship NOT duplicated
  assert.equal(normalizedExtended.work_experiences.length, 1);
  assert.equal(normalizedExtended.work_experiences[0].id, 'exp-1');
  // Legacy FYP NOT duplicated
  assert.equal(normalizedExtended.projects.length, 1);
  assert.equal(normalizedExtended.projects[0].id, 'proj-fyp');
  // Matching legacy certification deduplicated while unique legacy certification preserved
  assert.equal(normalizedExtended.certifications.length, 2);
  assert.equal(normalizedExtended.certifications[0].source, 'detailed');
  assert.equal(normalizedExtended.certifications[1].name, 'OSHA Safety Induction');
});

test('Step 5B.2: Explicit role-based visibility allowlists redact private fields across all non-owner views', () => {
  const combined: ExtendedGraduateProfile & Partial<GraduatePrivateProfile> = {
    ...createLegacySampleProfile(),
    academic_stage: 'fresh_graduate',
    opportunity_preference: 'full_time',
    current_location: 'Kota Kinabalu, Sabah',
    linkedin_url: 'https://linkedin.com/in/aisyah-sabah',
    github_url: 'https://github.com/aisyah-sabah',
    other_links: [{ id: 'l-1', label: 'Site', url: 'https://aisyah.dev' }],
    // Simulate accidental attachment of private fields on an object
    professional_references: [
      {
        id: 'ref-1',
        name: 'Dr. Secret Referee',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: 'referee@ums.edu.my',
        phone: '019-1112222',
        consent_attested: true,
        consent_attested_at: '2026-12-19T00:00:00.000Z',
      },
    ],
    profile_photo_path: 'graduates/grad-aisyah/portrait.webp',
    resume_preferences: getDefaultResumePreferences('modern'),
  };

  // Unauthenticated visitor receives null
  assert.equal(projectProfileForRole(combined, 'public'), null);

  // CEDeC receives academic/professional profile but NEVER private resume fields
  const cedecView = projectProfileForRole(combined, 'cedec_admin')!;
  assert.equal(cedecView.email, 'aisyah.stem@gmail.com');
  for (const privKey of PRIVATE_ONLY_FIELD_NAMES) {
    assert.equal(privKey in cedecView, false);
  }

  // Employer masked view excludes direct contact/social links/current_location AND all private fields
  const maskedView = projectProfileForRole(combined, 'employer_masked')!;
  assert.equal(maskedView.is_masked_preview, true);
  assert.ok(String(maskedView.email).includes('***'));
  assert.ok(String(maskedView.phone).includes('***'));
  assert.equal(maskedView.portfolio_url, '');
  assert.equal('linkedin_url' in maskedView, false);
  assert.equal('github_url' in maskedView, false);
  assert.equal('other_links' in maskedView, false);
  assert.equal('current_location' in maskedView, false);
  for (const privKey of PRIVATE_ONLY_FIELD_NAMES) {
    assert.equal(privKey in maskedView, false);
  }

  // Employer masked view returns null when employer_preview_consent is false
  assert.equal(
    projectProfileForRole({ ...combined, employer_preview_consent: false }, 'employer_masked'),
    null
  );

  // Employer referral view gets contact & professional links, but NEVER private fields
  const referralView = projectProfileForRole(combined, 'employer_referral')!;
  assert.equal(referralView.email, 'aisyah.stem@gmail.com');
  assert.equal(referralView.linkedin_url, 'https://linkedin.com/in/aisyah-sabah');
  for (const privKey of PRIVATE_ONLY_FIELD_NAMES) {
    assert.equal(privKey in referralView, false);
  }

  // Private profile helper strictly enforces authenticated graduate owner only
  const privRecord: GraduatePrivateProfile = {
    graduate_id: 'grad-aisyah',
    user_id: 'user-grad-aisyah',
    professional_references: combined.professional_references!,
    profile_photo_path: combined.profile_photo_path!,
    resume_preferences: combined.resume_preferences!,
    updated_at: '2026-12-19T00:00:00.000Z',
  };
  assert.ok(projectPrivateProfileForOwner(privRecord, 'user-grad-aisyah', 'graduate') !== null);
  assert.equal(projectPrivateProfileForOwner(privRecord, 'user-grad-other', 'graduate'), null);
  assert.equal(projectPrivateProfileForOwner(privRecord, 'user-cedec-admin', 'cedec_admin'), null);
  assert.equal(projectPrivateProfileForOwner(privRecord, 'user-emp-kibing', 'employer'), null);
});

test('Step 5B.1 Regression Check: Existing graduation year range, certifications array validation, and completion weights remain completely unchanged', () => {
  assert.equal(GRADUATION_YEAR_OPTIONS[0], 2035);
  assert.equal(GRADUATION_YEAR_OPTIONS[GRADUATION_YEAR_OPTIONS.length - 1], 1980);
  assert.ok(PROFILE_ARRAY_FIELDS.includes('certifications'));
  assert.equal(validateGraduateProfilePayload({ certifications: 'NotAnArray' }).valid, false);
  assert.equal(calculateProfileCompletion(createLegacySampleProfile()), 100);
});

test('Step 5B.2c (DB5-007): Owner-bound profile photograph path validation covers all 8 mandatory scenarios without regex interpolation', () => {
  const ownerGradId = 'grad-550e8400-e29b-41d4-a716-446655440000';
  const otherGradId = 'grad-999e8400-e29b-41d4-a716-446655440999';

  // 1. Valid path for the correct graduate (UUID-style and seed-style graduate IDs, all 4 extensions)
  assert.equal(
    validateProfilePhotoPath(`graduates/${ownerGradId}/portrait-01.webp`, ownerGradId).valid,
    true
  );
  assert.equal(
    validateProfilePhotoPath('graduates/grad-aisyah/avatar_01.jpg', 'grad-aisyah').valid,
    true
  );
  assert.equal(
    validateProfilePhotoPath('graduates/grad-aisyah/avatar_01.jpeg', 'grad-aisyah').valid,
    true
  );
  assert.equal(
    validateProfilePhotoPath('graduates/grad-aisyah/avatar_01.png', 'grad-aisyah').valid,
    true
  );

  // Direct equality safety: graduate IDs with regex metacharacters do NOT match wildcards
  assert.equal(
    validateProfilePhotoPath('graduates/grad.test/avatar.jpg', 'grad.test').valid,
    true
  );
  assert.equal(
    validateProfilePhotoPath('graduates/gradXtest/avatar.jpg', 'grad.test').valid,
    false
  );

  // 2. Valid-looking path belonging to another graduate -> REJECTED
  const wrongOwnerRes = validateProfilePhotoPath(
    `graduates/${otherGradId}/portrait-01.webp`,
    ownerGradId
  );
  assert.equal(wrongOwnerRes.valid, false);
  assert.ok(wrongOwnerRes.error?.includes('does not belong'));

  // 3. Missing photograph (null / undefined / empty string) -> PERMITTED as null
  assert.deepEqual(validateProfilePhotoPath(null, ownerGradId), { valid: true, value: null });
  assert.deepEqual(validateProfilePhotoPath(undefined, ownerGradId), { valid: true, value: null });
  assert.deepEqual(validateProfilePhotoPath('', ownerGradId), { valid: true, value: null });

  // 4. Invalid extension (.svg, .gif, .html, double-dot hidden file) -> REJECTED
  assert.equal(validateProfilePhotoPath(`graduates/${ownerGradId}/photo.svg`, ownerGradId).valid, false);
  assert.equal(validateProfilePhotoPath(`graduates/${ownerGradId}/photo.gif`, ownerGradId).valid, false);
  assert.equal(validateProfilePhotoPath(`graduates/${ownerGradId}/photo.html`, ownerGradId).valid, false);
  assert.equal(validateProfilePhotoPath(`graduates/${ownerGradId}/.hidden.jpg`, ownerGradId).valid, false);

  // 5. Path traversal, backslashes, and absolute paths -> REJECTED
  assert.equal(
    validateProfilePhotoPath(`graduates/${ownerGradId}/../${otherGradId}/avatar.jpg`, ownerGradId).valid,
    false
  );
  assert.equal(
    validateProfilePhotoPath(`graduates\\${ownerGradId}\\avatar.jpg`, ownerGradId).valid,
    false
  );
  assert.equal(
    validateProfilePhotoPath(`/graduates/${ownerGradId}/avatar.jpg`, ownerGradId).valid,
    false
  );

  // 6. External URL, signed URL (query params), and base64/data URLs -> REJECTED
  assert.equal(
    validateProfilePhotoPath('https://cdn.example.com/graduates/grad-aisyah/photo.jpg', 'grad-aisyah').valid,
    false
  );
  assert.equal(
    validateProfilePhotoPath(
      `graduates/${ownerGradId}/avatar.jpg?token=signed-secret`,
      ownerGradId
    ).valid,
    false
  );
  assert.equal(
    validateProfilePhotoPath('data:image/jpeg;base64,/9j/4AAQSkZJRg==', ownerGradId).valid,
    false
  );

  // 7. Unexpected directory prefix or nested subdirectory -> REJECTED
  assert.equal(
    validateProfilePhotoPath(`avatars/${ownerGradId}/avatar.jpg`, ownerGradId).valid,
    false
  );
  assert.equal(
    validateProfilePhotoPath(`graduates/${ownerGradId}/nested/avatar.jpg`, ownerGradId).valid,
    false
  );

  // 8. Excessive path length (> 255 characters) -> REJECTED
  const tooLongPath = `graduates/${ownerGradId}/${'a'.repeat(230)}.jpg`;
  assert.ok(tooLongPath.length > 255);
  assert.equal(validateProfilePhotoPath(tooLongPath, ownerGradId).valid, false);

  // Client mutation payload still blocks direct profile_photo_path assignment
  assert.equal(
    validatePrivateProfileMutationPayload({
      profile_photo_path: `graduates/${ownerGradId}/portrait-01.webp`,
    }).valid,
    false
  );
});

test('Step 5B.2c (Section 18): Employer masked previews exclude CGPA/additional_education/work_experiences and redact nested JSONB URLs, credential IDs, and embedded contact details', () => {
  const richProfile: ExtendedGraduateProfile & Partial<GraduatePrivateProfile> = {
    ...createLegacySampleProfile(),
    academic_stage: 'fresh_graduate',
    opportunity_preference: 'full_time',
    expected_graduation_month: '2026-06',
    cgpa: 3.85,
    cgpa_scale: 4.0,
    headline: 'Software Engineer — contact me at aisyah.private@gmail.com or 013-8824190',
    current_location: 'Kota Kinabalu, Sabah',
    linkedin_url: 'https://linkedin.com/in/aisyah-sabah',
    github_url: 'https://github.com/aisyah-sabah',
    other_links: [{ id: 'l-1', label: 'Blog', url: 'https://aisyah.dev' }],
    additional_education: [
      {
        id: 'edu-1',
        institution: 'Kolej Matrikulasi Labuan',
        qualification: 'Matriculation',
        programme: 'Science',
        start_month: '2021-07',
        end_month: '2022-05',
        is_current: false,
        cgpa: 3.92,
        cgpa_scale: 4.0,
        relevant_coursework: ['CS'],
        academic_honours: 'First Class',
      },
    ],
    work_experiences: [
      {
        id: 'exp-1',
        organisation: 'Confidential Sabah Employer Sdn Bhd',
        position: 'Junior Developer',
        experience_type: 'full_time',
        location: 'Kota Kinabalu',
        start_month: '2026-01',
        end_month: null,
        is_current: true,
        description: 'Internal software systems.',
        highlights: ['Reduced latency by 25%'],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        title: 'Solar Fault Monitor',
        role: 'Lead Developer',
        category: 'fyp',
        start_month: '2025-10',
        end_month: '2026-05',
        is_ongoing: false,
        description: 'Built demo at https://aisyah-personal.dev — email aisyah.stem@gmail.com for login.',
        technologies: ['TypeScript', 'PostgreSQL'],
        url: 'https://github.com/aisyah-sabah/solar-monitor',
        highlights: ['Call 013-8824190 for walkthrough'],
      },
    ],
    activities_awards: [
      {
        id: 'act-1',
        title: 'UMS Robotics Club',
        category: 'leadership',
        organisation: 'UMS',
        role: 'Vice President',
        start_month: '2024-09',
        end_month: '2025-08',
        is_ongoing: false,
        description: 'Reach club lead via aisyah.stem@gmail.com',
        achievement: 'Published at www.aisyah-robotics.org',
      },
    ],
    detailed_certifications: [
      {
        id: 'cert-1',
        name: 'AWS Certified Cloud Practitioner',
        issuer: 'AWS',
        issue_month: '2026-01',
        expiry_month: '2029-01',
        credential_id: 'AWS-SECRET-CRED-999',
        credential_url: 'https://aws.amazon.com/verify/aisyah-999',
      },
    ],
    professional_references: [
      {
        id: 'ref-1',
        name: 'Dr. Faridah',
        position: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: 'faridah@ums.edu.my',
        phone: '019-9991111',
        consent_attested: true,
        consent_attested_at: '2026-12-19T00:00:00.000Z',
      },
    ],
    profile_photo_path: 'graduates/grad-aisyah/avatar.webp',
    resume_preferences: getDefaultResumePreferences('classic'),
  };

  // Masked employer view must NOT disclose CGPA, additional_education, or work_experiences
  const masked = projectProfileForRole(richProfile, 'employer_masked')!;
  assert.ok(masked !== null);
  for (const gatedField of ADDITIONAL_CONSENT_OR_REFERRAL_FIELDS) {
    assert.equal(gatedField in masked, false, `Expected ${gatedField} to be excluded from employer_masked`);
  }

  // Nested project URL and embedded contact info / links MUST be redacted
  const maskedProjects = masked.projects as Array<{ url: string; description: string; highlights: string[] }>;
  assert.equal(maskedProjects.length, 1);
  assert.equal(maskedProjects[0].url, '');
  assert.equal(maskedProjects[0].description.includes('https://'), false);
  assert.equal(maskedProjects[0].description.includes('aisyah.stem@gmail.com'), false);
  assert.equal(maskedProjects[0].highlights[0].includes('013-8824190'), false);

  // Nested activities_awards embedded emails/URLs MUST be redacted
  const maskedActs = masked.activities_awards as Array<{ description: string; achievement: string }>;
  assert.equal(maskedActs[0].description.includes('aisyah.stem@gmail.com'), false);
  assert.equal(maskedActs[0].achievement.includes('www.aisyah-robotics.org'), false);

  // Nested certification credential_id & credential_url MUST be blanked in masked previews
  const maskedCerts = masked.detailed_certifications as Array<{
    name: string;
    credential_id: string;
    credential_url: string;
  }>;
  assert.equal(maskedCerts[0].name, 'AWS Certified Cloud Practitioner');
  assert.equal(maskedCerts[0].credential_id, '');
  assert.equal(maskedCerts[0].credential_url, '');

  // Headline embedded email & phone MUST be scrubbed
  assert.equal(String(masked.headline).includes('aisyah.private@gmail.com'), false);
  assert.equal(String(masked.headline).includes('013-8824190'), false);

  // Authorised CEDeC referral receives CGPA, education, work history, and unredacted links,
  // but STILL NEVER receives private profile fields
  const referral = projectProfileForRole(richProfile, 'employer_referral')!;
  assert.equal(referral.cgpa, 3.85);
  assert.equal(Array.isArray(referral.additional_education), true);
  assert.equal(Array.isArray(referral.work_experiences), true);
  for (const privKey of PRIVATE_ONLY_FIELD_NAMES) {
    assert.equal(privKey in referral, false);
  }

  // Direct unit check on redactStructuredFieldsForEmployerMasked
  const directRedacted = redactStructuredFieldsForEmployerMasked({
    headline: 'Visit https://portfolio.example.com',
  });
  assert.equal(String(directRedacted.headline).includes('https://'), false);
});

test('Step 5C.1: Zero-spread nested serializers strip unknown future properties across all roles and private records', () => {
  const dirtyExtended = {
    ...createLegacySampleProfile({
      employer_preview_consent: true,
      career_summary: 'Contact hidden@example.com or 012-9998888',
      fyp_title: 'Grid Analytics https://my-secret-site.example.com',
    }),
    other_links: [
      { id: 'l1', label: 'Blog', url: 'https://blog.example.com', nested_secret: 'LEAK_LINK' },
    ],
    additional_education: [
      {
        id: 'ed1',
        institution: 'UMS',
        qualification: 'Diploma',
        programme: 'IT',
        start_month: '2020-01',
        end_month: '2022-06',
        is_current: false,
        nested_secret: 'LEAK_EDU',
      },
    ],
    work_experiences: [
      {
        id: 'w1',
        organisation: 'Sabah Tech',
        position: 'Intern',
        experience_type: 'internship',
        start_month: '2025-01',
        end_month: '2025-06',
        is_current: false,
        nested_secret: 'LEAK_WORK',
      },
    ],
    projects: [
      {
        id: 'p1',
        title: 'Microgrid',
        category: 'fyp',
        description: 'Built telemetry',
        technologies: ['TypeScript'],
        url: 'https://github.com/secret',
        highlights: ['Won award'],
        nested_secret: 'LEAK_PROJ',
      },
    ],
    activities_awards: [
      {
        id: 'a1',
        title: 'Robotics',
        category: 'club',
        nested_secret: 'LEAK_ACT',
      },
    ],
    detailed_certifications: [
      {
        id: 'c1',
        name: 'AWS CP',
        issuer: 'AWS',
        nested_secret: 'LEAK_CERT',
      },
    ],
    future_top_level_sentinel: 'LEAK_TOP_LEVEL',
  } as any;

  for (const role of ['owner', 'cedec_admin', 'employer_referral', 'employer_masked'] as const) {
    const projected = projectProfileForRole(dirtyExtended, role);
    assert.ok(projected);
    const json = JSON.stringify(projected);
    assert.equal(json.includes('nested_secret'), false, `nested_secret leaked for role ${role}`);
    assert.equal(json.includes('LEAK_'), false, `sentinel leaked for role ${role}`);
    assert.equal(json.includes('future_top_level_sentinel'), false);
    if (role === 'employer_masked') {
      assert.equal(json.includes('hidden@example.com'), false);
      assert.equal(json.includes('012-9998888'), false);
      assert.equal(json.includes('https://my-secret-site.example.com'), false);
    }
  }

  const normalizedResume = normalizeProfileForResume(dirtyExtended);
  assert.equal(JSON.stringify(normalizedResume).includes('nested_secret'), false);
  assert.equal(JSON.stringify(normalizedResume).includes('LEAK_'), false);

  const dirtyPrivate = {
    graduate_id: 'grad-aisyah',
    user_id: 'user-aisyah',
    professional_references: [
      {
        id: 'ref-1',
        name: 'Dr. Mentor',
        title: 'Lecturer',
        organisation: 'UMS',
        relationship: 'Supervisor',
        email: 'mentor@ums.edu.my',
        phone: '088-320000',
        consent_attested: true,
        consent_attested_at: '2026-12-19T00:00:00.000Z',
        nested_ref_secret: 'LEAK_REF',
      },
    ],
    profile_photo_path: 'graduates/grad-aisyah/avatar.webp',
    resume_preferences: { template: 'classic', injected_pref: 'LEAK_PREF' },
    updated_at: '2026-12-19T00:00:00.000Z',
    future_private_col: 'LEAK_PRIVATE_TOP',
  } as any;

  const ownerPriv = projectPrivateProfileForOwner(dirtyPrivate, 'user-aisyah', 'graduate');
  assert.ok(ownerPriv);
  const privJson = JSON.stringify(ownerPriv);
  assert.equal(privJson.includes('nested_ref_secret'), false);
  assert.equal(privJson.includes('LEAK_'), false);
  assert.equal(privJson.includes('injected_pref'), false);
  assert.equal(privJson.includes('future_private_col'), false);
});

test('Step 5C.1a (SEC-5C-001 & SEC-5C-004): projectProfileForRole employer_masked enforces account_consent === true and scrubs preferred_location, languages, and all user-controlled text', () => {
  const base = createLegacySampleProfile({
    account_consent: true,
    employer_preview_consent: true,
    full_name: 'Aisyah Binti Rahman sentinel@example.invalid',
    preferred_location: 'Contact sentinel@example.invalid — Kota Kinabalu',
    languages: ['Bahasa Melayu', 'English, 088-320000'],
    availability: 'Reach https://sentinel.example.invalid after June',
    programme: 'Software Engineering (linkedin.com/in/sentinel)',
  });

  // Fail-closed when account_consent is false or non-Boolean even if employer_preview_consent is true
  assert.equal(
    projectProfileForRole({ ...base, account_consent: false, employer_preview_consent: true }, 'employer_masked'),
    null
  );
  assert.equal(
    projectProfileForRole(
      { ...base, account_consent: 'true' as unknown as boolean, employer_preview_consent: true },
      'employer_masked'
    ),
    null
  );

  const masked = projectProfileForRole(base, 'employer_masked');
  assert.ok(masked);
  const serialized = JSON.stringify(masked);
  assert.equal(serialized.includes('sentinel@example.invalid'), false);
  assert.equal(serialized.includes('088-320000'), false);
  assert.equal(serialized.includes('sentinel.example.invalid'), false);
  assert.equal(serialized.includes('linkedin.com/in/sentinel'), false);
  assert.equal(String(masked.preferred_location).includes('Kota Kinabalu'), true);
  assert.equal(Array.isArray(masked.languages) && masked.languages.includes('Bahasa Melayu'), true);
});

test('Step 5C.2: CGPA NUMERIC(5,2) decimal precision, empty extended defaults, and UTF-8 JSON byte length helper', async () => {
  const { createEmptyExtendedProfileFields, measureJsonByteLength } = await import(
    './profileFoundation.ts'
  );

  // Valid 0, 1, and 2 decimal places accepted
  assert.equal(validateCgpaPair(null, null).valid, true);
  assert.equal(validateCgpaPair(0, 4).valid, true);
  assert.equal(validateCgpaPair(3.7, 4.0).valid, true);
  assert.equal(validateCgpaPair(3.75, 4.00).valid, true);
  assert.equal(validateCgpaPair(99.99, 100.0).valid, true);

  // More than 2 decimal places rejected (PostgreSQL NUMERIC(5,2) fidelity)
  const threeDecCgpa = validateCgpaPair(3.756, 4.0);
  assert.equal(threeDecCgpa.valid, false);
  assert.match(threeDecCgpa.error || '', /2 decimal places/i);

  const threeDecScale = validateCgpaPair(3.5, 4.125);
  assert.equal(threeDecScale.valid, false);
  assert.match(threeDecScale.error || '', /2 decimal places/i);

  // One without the other rejected
  assert.equal(validateCgpaPair(3.5, null).valid, false);
  assert.equal(validateCgpaPair(null, 4.0).valid, false);

  // Empty extended profile defaults contain all 15 fields safely initialized
  const emptyExt = createEmptyExtendedProfileFields();
  assert.equal(emptyExt.academic_stage, null);
  assert.equal(emptyExt.opportunity_preference, null);
  assert.equal(emptyExt.expected_graduation_month, null);
  assert.equal(emptyExt.cgpa, null);
  assert.equal(emptyExt.cgpa_scale, null);
  assert.equal(emptyExt.headline, '');
  assert.equal(emptyExt.current_location, '');
  assert.equal(emptyExt.linkedin_url, '');
  assert.equal(emptyExt.github_url, '');
  assert.deepEqual(emptyExt.other_links, []);
  assert.deepEqual(emptyExt.additional_education, []);
  assert.deepEqual(emptyExt.work_experiences, []);
  assert.deepEqual(emptyExt.projects, []);
  assert.deepEqual(emptyExt.activities_awards, []);
  assert.deepEqual(emptyExt.detailed_certifications, []);

  // Multi-byte UTF-8 characters measured accurately in bytes (not UTF-16 code units)
  const asciiBytes = measureJsonByteLength({ s: 'abc' });
  const utf8Bytes = measureJsonByteLength({ s: '🇲🇾' });
  assert.ok(utf8Bytes > asciiBytes);
});

test('Step 5C.3 (VAL-5C-001): Strict CGPA validation rejects arrays, objects, booleans, whitespace, radix/scientific/malformed strings, and >2 decimals while preserving valid 0, 100 scale, and clearing', () => {
  // Invalid non-number / coerced values MUST all be rejected
  const invalidValues: unknown[] = [
    [],
    [3.5],
    [0],
    {},
    { valueOf: () => 3.5 },
    true,
    false,
    '   ',
    '\t\n',
    ' 3.5',
    '3.5 ',
    '0x3',
    '0X3',
    '0b11',
    '0B11',
    '0o3',
    '0O3',
    '1e1',
    '3.5e0',
    '+3.5',
    '.5',
    '3.',
    '3.5.0',
    'abc',
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    3.123,
    4.001,
  ];

  for (const bad of invalidValues) {
    const cgpaBad = validateCgpaPair(bad, 4.0);
    assert.equal(cgpaBad.valid, false, `Expected cgpa=${JSON.stringify(bad)} to be rejected`);
    assert.equal(cgpaBad.field, 'cgpa');

    const scaleBad = validateCgpaPair(3.5, bad);
    assert.equal(scaleBad.valid, false, `Expected cgpa_scale=${JSON.stringify(bad)} to be rejected`);
    assert.equal(scaleBad.field, 'cgpa_scale');
  }

  // Single-member malformed payload fails on the malformed field rather than missing-pair
  const singleBadArr = validateCgpaPair([], null);
  assert.equal(singleBadArr.valid, false);
  assert.equal(singleBadArr.field, 'cgpa');

  const singleBadScale = validateCgpaPair(null, '0x4');
  assert.equal(singleBadScale.valid, false);
  assert.equal(singleBadScale.field, 'cgpa_scale');

  // Strict JSON mode rejects numeric strings and empty string (requires finite JSON number | null)
  assert.equal(validateCgpaPair('3.65', 4.0, '', { allowNumericStrings: false }).valid, false);
  assert.equal(validateCgpaPair(3.65, '4.0', '', { allowNumericStrings: false }).valid, false);
  assert.equal(validateCgpaPair('', '', '', { allowNumericStrings: false }).valid, false);
  assert.equal(validateCgpaPair(3.65, 4.0, '', { allowNumericStrings: false }).valid, true);
  assert.equal(validateCgpaPair(0, 4.0, '', { allowNumericStrings: false }).valid, true);
  assert.equal(validateCgpaPair(null, null, '', { allowNumericStrings: false }).valid, true);

  // Additional education strict JSON CGPA validation
  const addEduBad = validateAdditionalEducation(
    [
      {
        id: 'edu-val-1',
        institution: 'UMS',
        qualification: 'Bachelor',
        programme: 'CS',
        start_month: '2022-09',
        end_month: '2026-06',
        is_current: false,
        cgpa: [] as unknown as number,
        cgpa_scale: 4.0,
      },
    ],
    { strictJsonNumbers: true }
  );
  assert.equal(addEduBad.valid, false);
  assert.equal(addEduBad.field, 'additional_education[0].cgpa');

  const addEduStringRejected = validateAdditionalEducation(
    [
      {
        id: 'edu-val-2',
        institution: 'UMS',
        qualification: 'Bachelor',
        programme: 'CS',
        start_month: '2022-09',
        end_month: '2026-06',
        is_current: false,
        cgpa: '3.75' as unknown as number,
        cgpa_scale: 4.0,
      },
    ],
    { strictJsonNumbers: true }
  );
  assert.equal(addEduStringRejected.valid, false);
  assert.equal(addEduStringRejected.field, 'additional_education[0].cgpa');

  // Valid edge cases preserved: 0 / 4.00, 100 / 100, and explicit clearing
  assert.deepEqual(validateCgpaPair(0, 4), { valid: true, value: { cgpa: 0, cgpa_scale: 4 } });
  assert.deepEqual(validateCgpaPair(100, 100), {
    valid: true,
    value: { cgpa: 100, cgpa_scale: 100 },
  });
  assert.deepEqual(validateCgpaPair(null, null), {
    valid: true,
    value: { cgpa: null, cgpa_scale: null },
  });
});

test('Step 5C.3 (VAL-5C-002): Allowlisted server field path parser maps scalar & indexed structured fields safely and rejects untrusted paths', async () => {
  const { parseTrustedServerFieldPath } = await import('./profileValidationMap.ts');

  assert.deepEqual(parseTrustedServerFieldPath('cgpa'), {
    kind: 'scalar',
    section: 'academic',
    fieldKey: 'cgpa',
    elementId: 'prof-cgpa',
  });
  assert.deepEqual(parseTrustedServerFieldPath('cgpa_scale'), {
    kind: 'scalar',
    section: 'academic',
    fieldKey: 'cgpa',
    elementId: 'prof-cgpa-scale',
  });
  assert.deepEqual(parseTrustedServerFieldPath('headline'), {
    kind: 'scalar',
    section: 'personal',
    fieldKey: 'headline',
    elementId: 'prof-headline',
  });
  assert.deepEqual(parseTrustedServerFieldPath('academic_stage'), {
    kind: 'scalar',
    section: 'academic',
    fieldKey: null,
    elementId: 'prof-academic-stage',
  });
  assert.deepEqual(parseTrustedServerFieldPath('additional_education[0].cgpa'), {
    kind: 'structured',
    section: 'academic',
    arrayKey: 'additional_education',
    index: 0,
    subField: 'cgpa',
  });
  assert.deepEqual(parseTrustedServerFieldPath('work_experiences[1].start_month'), {
    kind: 'structured',
    section: 'work',
    arrayKey: 'work_experiences',
    index: 1,
    subField: 'start_month',
  });
  assert.deepEqual(parseTrustedServerFieldPath('projects[0].url'), {
    kind: 'structured',
    section: 'projects',
    arrayKey: 'projects',
    index: 0,
    subField: 'url',
  });
  assert.deepEqual(parseTrustedServerFieldPath('professional_references[0].consent_attested'), {
    kind: 'structured',
    section: 'references',
    arrayKey: 'professional_references',
    index: 0,
    subField: 'consent_attested',
  });
  assert.deepEqual(parseTrustedServerFieldPath('professional_references'), {
    kind: 'structured',
    section: 'references',
    arrayKey: 'professional_references',
    index: null,
    subField: null,
  });

  // Untrusted, injected, prototype, out-of-range, or unknown field paths MUST return null
  const rejectedPaths: unknown[] = [
    null,
    undefined,
    123,
    '',
    '   ',
    'unknown_field',
    '__proto__',
    'constructor',
    'prototype',
    'projects[0].__proto__',
    'projects[-1].url',
    'projects[50].url',
    'projects[0].unknown_subfield',
    'projects[0].url<script>alert(1)</script>',
    'cgpa; DROP TABLE users',
    '#prof-cgpa',
  ];
  for (const bad of rejectedPaths) {
    assert.equal(
      parseTrustedServerFieldPath(bad),
      null,
      `Expected untrusted field path ${JSON.stringify(bad)} to return null`
    );
  }
});

test('Step 5C.3 (UX-5C-003): Save lifecycle reconciliation preserves newer concurrent edits while adopting server values for unmodified submitted fields', async () => {
  const {
    reconcileCoreDraftAfterSave,
    reconcileExtendedDraftAfterSave,
    reconcileReferencesDraftAfterSave,
  } = await import('./profileSaveLifecycle.ts');
  const { createEmptyExtendedProfileFields } = await import('./profileFoundation.ts');

  // 1. Core profile concurrent edit preservation
  const submittedCore = createLegacySampleProfile({
    full_name: 'Aisyah Binti Rahman',
    career_summary: 'Submitted summary v1',
    expected_salary_rm: 3200,
  });
  const currentCore = {
    ...submittedCore,
    career_summary: 'User kept typing summary v2 while save was pending',
  };
  const savedFromServer = {
    ...submittedCore,
    completion_score: 96,
    updated_at: '2026-12-23T10:00:00.000Z',
  };

  const coreRec = reconcileCoreDraftAfterSave({
    currentDraft: currentCore,
    currentSalaryInput: '3500',
    submittedCore,
    submittedSalaryInput: '3200',
    savedFromServer,
  });
  assert.equal(coreRec.preservedNewerEdits, true);
  assert.equal(coreRec.nextDraft.career_summary, 'User kept typing summary v2 while save was pending');
  assert.equal(coreRec.nextSalaryInput, '3500');
  assert.equal(coreRec.nextDraft.updated_at, '2026-12-23T10:00:00.000Z');

  // Clean core save adopts server values without flagging newer edits
  const coreClean = reconcileCoreDraftAfterSave({
    currentDraft: submittedCore,
    currentSalaryInput: '3200',
    submittedCore,
    submittedSalaryInput: '3200',
    savedFromServer,
  });
  assert.equal(coreClean.preservedNewerEdits, false);
  assert.equal(coreClean.nextDraft.career_summary, 'Submitted summary v1');

  // 2. Extended profile concurrent edit preservation (Scenario D)
  const submittedExt = {
    ...createEmptyExtendedProfileFields(),
    headline: 'Headline v1',
    current_location: 'Kota Kinabalu',
    cgpa: 3.75,
    cgpa_scale: 4,
  };
  const currentExt = {
    ...submittedExt,
    current_location: 'Sandakan, Sabah (edited during pending save)',
  };
  const savedExtServer = {
    ...submittedExt,
    headline: 'Headline v1',
  };

  const extRec = reconcileExtendedDraftAfterSave({
    currentDraft: currentExt,
    currentCgpaInput: '3.75',
    currentScaleInput: '4',
    submittedExt,
    submittedCgpaInput: '3.75',
    submittedScaleInput: '4',
    savedFromServer: savedExtServer,
  });
  assert.equal(extRec.preservedNewerEdits, true);
  assert.equal(extRec.nextDraft.headline, 'Headline v1');
  assert.equal(extRec.nextDraft.current_location, 'Sandakan, Sabah (edited during pending save)');

  // 3. References concurrent edit preservation
  const refSubmitted = [
    {
      id: 'ref-1',
      name: 'Dr. Submitted Referee',
      position: 'Lecturer',
      organisation: 'UMS',
      relationship: 'Supervisor',
      email: 'ref1@example.invalid',
      phone: '',
      consent_attested: true,
      consent_attested_at: '',
    },
  ];
  const refServer = [
    {
      ...refSubmitted[0],
      consent_attested_at: '2026-12-23T10:05:00.000Z',
    },
  ];
  const refConcurrent = [
    ...refSubmitted,
    {
      id: 'ref-2',
      name: 'Dr. Added During Save',
      position: 'Dean',
      organisation: 'UMS',
      relationship: 'Advisor',
      email: 'ref2@example.invalid',
      phone: '',
      consent_attested: true,
      consent_attested_at: '',
    },
  ];

  const refRec = reconcileReferencesDraftAfterSave({
    currentDraft: refConcurrent,
    submittedRefs: refSubmitted,
    savedFromServer: refServer,
  });
  assert.equal(refRec.preservedNewerEdits, true);
  assert.equal(refRec.nextDraft.length, 2);
  assert.equal(refRec.nextDraft[1].name, 'Dr. Added During Save');
});

test('Step 5C.3 Final Safeguard (UX-5C-004): computeDirtyLayerSummary tracks Core, Extended, Private References, and unfinished entries independently', async () => {
  const { computeDirtyLayerSummary, parseOptionalDecimalDraftInput } = await import(
    './profileSaveLifecycle.ts'
  );
  const { createEmptyExtendedProfileFields } = await import('./profileFoundation.ts');

  // Strict decimal parser rejects malformed numeric strings while preserving valid values & empty
  assert.equal(parseOptionalDecimalDraftInput(''), null);
  assert.equal(parseOptionalDecimalDraftInput('   '), 'invalid');
  assert.equal(parseOptionalDecimalDraftInput('3.75'), 3.75);
  assert.equal(parseOptionalDecimalDraftInput('4'), 4);
  assert.equal(parseOptionalDecimalDraftInput('1e2'), 'invalid');
  assert.equal(parseOptionalDecimalDraftInput('-3.5'), 'invalid');
  assert.equal(parseOptionalDecimalDraftInput('abc'), 'invalid');

  const savedCore = createLegacySampleProfile({
    full_name: 'Aisyah Binti Rahman',
    phone: '+60123456789',
    expected_salary_rm: 3200,
  });
  const savedExt = {
    ...createEmptyExtendedProfileFields(),
    headline: 'Mechanical Engineering Graduate',
    cgpa: 3.75,
    cgpa_scale: 4,
  };
  const savedRefs = [
    {
      id: 'ref-1',
      name: 'Dr. Aminah',
      position: 'Senior Lecturer',
      organisation: 'UMS',
      relationship: 'FYP Supervisor',
      email: 'aminah@example.invalid',
      phone: '',
      consent_attested: true,
      consent_attested_at: '2026-12-23T09:00:00.000Z',
    },
  ];

  // Clean baseline -> zero dirty layers
  const clean = computeDirtyLayerSummary({
    savedCore,
    coreDraft: { ...savedCore },
    salaryInput: '3200',
    extLoaded: true,
    savedExt,
    extDraft: { ...savedExt },
    cgpaInput: '3.75',
    cgpaScaleInput: '4',
    savedRefs,
    refsDraft: savedRefs.map((r) => ({ ...r })),
    structuredDraftOpen: false,
    structuredDraftDirty: false,
  });
  assert.equal(clean.anyDirty, false);
  assert.deepEqual(clean.dirtyLayers, []);

  // Scenario B: Saving Core does NOT clear dirty Extended or dirty Private References
  const partialDirty = computeDirtyLayerSummary({
    savedCore,
    coreDraft: { ...savedCore }, // Core is now clean
    salaryInput: '3200',
    extLoaded: true,
    savedExt,
    extDraft: { ...savedExt, headline: 'Updated Headline Still Unsaved' },
    cgpaInput: '3.75',
    cgpaScaleInput: '4',
    savedRefs,
    refsDraft: [
      ...savedRefs.map((r) => ({ ...r })),
      {
        id: 'ref-2',
        name: 'Ir. Chong',
        position: 'Lead Engineer',
        organisation: 'Sabah Energy',
        relationship: 'Internship Manager',
        email: 'chong@example.invalid',
        phone: '',
        consent_attested: true,
        consent_attested_at: '',
      },
    ],
    structuredDraftOpen: false,
    structuredDraftDirty: false,
  });
  assert.equal(partialDirty.coreDirty, false);
  assert.equal(partialDirty.extDirty, true);
  assert.equal(partialDirty.refsDirty, true);
  assert.equal(partialDirty.anyDirty, true);
  assert.deepEqual(partialDirty.dirtyLayers, ['extended', 'references']);

  // Malformed CGPA input marks extended dirty so Save & Continue cannot treat it as clean
  const badCgpaDirty = computeDirtyLayerSummary({
    savedCore,
    coreDraft: { ...savedCore },
    salaryInput: '3200',
    extLoaded: true,
    savedExt,
    extDraft: { ...savedExt },
    cgpaInput: '3.75abc',
    cgpaScaleInput: '4',
    savedRefs,
    refsDraft: savedRefs.map((r) => ({ ...r })),
    structuredDraftOpen: false,
    structuredDraftDirty: false,
  });
  assert.equal(badCgpaDirty.extDirty, true);
  assert.ok(badCgpaDirty.extDirtyKeys.includes('cgpa'));
  assert.equal(badCgpaDirty.anyDirty, true);

  // Unfinished dirty structured entry marks anyDirty even when persisted arrays match baseline
  const unfinishedOnly = computeDirtyLayerSummary({
    savedCore,
    coreDraft: { ...savedCore },
    salaryInput: '3200',
    extLoaded: true,
    savedExt,
    extDraft: { ...savedExt },
    cgpaInput: '3.75',
    cgpaScaleInput: '4',
    savedRefs,
    refsDraft: savedRefs.map((r) => ({ ...r })),
    structuredDraftOpen: true,
    structuredDraftDirty: true,
  });
  assert.equal(unfinishedOnly.unfinishedEntryOpen, true);
  assert.equal(unfinishedOnly.hasUnfinishedStructuredDraft, true);
  assert.equal(unfinishedOnly.anyDirty, true);
});

test('Step 5C.3 Final Safeguard (UX-5C-004): evaluateSaveAndContinueOutcome blocks navigation on newer edits, partial saves, unfinished entries, dirty layers, or session changes', async () => {
  const { evaluateSaveAndContinueOutcome } = await import('./profileSaveLifecycle.ts');
  const { PROFILE_EDITOR_EN, PROFILE_EDITOR_BM } = await import('./profileEditorI18n.ts');

  const cleanSummary = {
    anyDirty: false,
    unfinishedEntryOpen: false,
    hasUnfinishedStructuredDraft: false,
    dirtyLayers: [] as ('core' | 'extended' | 'references')[],
  };

  // Scenario A: Delayed save resolved successfully, but newer concurrent edits were preserved -> MUST block navigation
  const scenarioA = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: true,
    preservedNewerEdits: true,
    remainingDirty: {
      anyDirty: true,
      unfinishedEntryOpen: false,
      hasUnfinishedStructuredDraft: false,
      dirtyLayers: ['extended'],
    },
  });
  assert.equal(scenarioA.canNavigate, false);
  assert.equal(scenarioA.reason, 'newer_edits_remain');
  assert.equal(scenarioA.preservedNewerEdits, true);
  assert.deepEqual(scenarioA.remainingDirtyLayers, ['extended']);

  // Scenario A (edge): Even if caller reports clean summary, preservedNewerEdits=true still blocks navigation
  const scenarioAEdge = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: true,
    preservedNewerEdits: true,
    remainingDirty: cleanSummary,
  });
  assert.equal(scenarioAEdge.canNavigate, false);
  assert.equal(scenarioAEdge.reason, 'newer_edits_remain');

  // Scenario B: Core request succeeded, but References or Employment Status still dirty -> MUST block navigation
  const scenarioB = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: true,
    preservedNewerEdits: false,
    remainingDirty: {
      anyDirty: true,
      unfinishedEntryOpen: false,
      hasUnfinishedStructuredDraft: false,
      dirtyLayers: ['references'],
    },
    statusDirtyAfterSave: true,
  });
  assert.equal(scenarioB.canNavigate, false);
  assert.equal(scenarioB.reason, 'dirty_layers_remain');
  assert.deepEqual(scenarioB.remainingDirtyLayers, ['references', 'employment_status']);

  // Scenario C: Failed or partially successful save -> MUST block navigation
  const scenarioC = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: false,
    preservedNewerEdits: false,
    remainingDirty: {
      anyDirty: true,
      unfinishedEntryOpen: false,
      hasUnfinishedStructuredDraft: false,
      dirtyLayers: ['extended'],
    },
  });
  assert.equal(scenarioC.canNavigate, false);
  assert.equal(scenarioC.reason, 'request_failed');

  // Scenario E: Unfinished structured entry open -> MUST block navigation
  const scenarioE = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: true,
    preservedNewerEdits: false,
    remainingDirty: {
      anyDirty: true,
      unfinishedEntryOpen: true,
      hasUnfinishedStructuredDraft: true,
      dirtyLayers: [],
    },
  });
  assert.equal(scenarioE.canNavigate, false);
  assert.equal(scenarioE.reason, 'unfinished_entry');

  // Scenario G: All requests succeeded, no newer edits, zero dirty layers, session valid -> ALLOW navigation
  const scenarioG = evaluateSaveAndContinueOutcome({
    sessionValid: true,
    requestsSucceeded: true,
    preservedNewerEdits: false,
    remainingDirty: cleanSummary,
    statusDirtyAfterSave: false,
  });
  assert.equal(scenarioG.canNavigate, true);
  assert.equal(scenarioG.reason, 'ready');
  assert.deepEqual(scenarioG.remainingDirtyLayers, []);

  // Scenario H: Session invalidated mid-flight -> MUST block navigation even if requests succeeded
  const scenarioH = evaluateSaveAndContinueOutcome({
    sessionValid: false,
    requestsSucceeded: true,
    preservedNewerEdits: false,
    remainingDirty: cleanSummary,
  });
  assert.equal(scenarioH.canNavigate, false);
  assert.equal(scenarioH.reason, 'session_invalidated');

  // Bilingual notice parity for preserved newer edits & Save/Switch Role guard states
  for (const key of [
    'navGuardNewerEditsRemain',
    'navGuardReturnToEditingBtn',
    'navGuardSwitchingBtn',
    'navGuardRetrySwitchBtn',
    'navGuardBlockedValidation',
    'navGuardBlockedSaveFailed',
    'navGuardSwitchFailedAfterSave',
    'navGuardSessionExpired',
  ] as const) {
    assert.ok(PROFILE_EDITOR_EN[key].length > 5, `EN ${key} must be populated`);
    assert.ok(PROFILE_EDITOR_BM[key].length > 5, `BM ${key} must be populated`);
    assert.notEqual(PROFILE_EDITOR_EN[key], PROFILE_EDITOR_BM[key], `${key} must be translated`);
  }
});






