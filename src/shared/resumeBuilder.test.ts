import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RESUME_COLOR_THEMES,
  RESUME_FONT_PRESETS,
  RESUME_PAGE_SIZES,
  RESUME_SECTION_IDS,
  RESUME_SPACING_PRESETS,
  RESUME_TEMPLATE_IDS,
  type ExtendedGraduateProfileFields,
  type ProfessionalReferenceEntry,
} from './profileContracts.ts';
import type { GraduateProfile } from './types.ts';
import {
  getDefaultResumePreferences,
  inspectStoredResumePreferences,
  normalizeProfileForResume,
  normalizeResumePreferences,
  validateResumePreferencesForWrite,
} from './profileFoundation.ts';
import {
  applyTemplateSwitch,
  areResumePreferencesEqual,
  buildResumeDocumentCssVars,
  createCanonicalDefaultPreferences,
  planResumeLayoutSections,
  resolveEffectiveResumePreferences,
  RESUME_COLOR_THEME_TOKENS,
  RESUME_FONT_PRESET_TOKENS,
  RESUME_PAGE_SIZE_TOKENS,
  RESUME_SPACING_TOKENS,
  RESUME_TEMPLATE_DEFAULTS,
} from './resumeTemplateDefaults.ts';
import { TRANSLATIONS } from './i18n.ts';
import {
  buildSafeResumeDocumentData,
  DEFAULT_RESUME_TEMPLATE_ID,
  formatCertificationDates,
  formatCgpaDisplay,
  formatEducationTimeline,
  formatResumeDateRange,
  formatResumeDisplayUrl,
  formatResumeYearMonth,
  getResumeTemplateMetadata,
  getVisibleResumeSections,
  hasResumeSectionContent,
  isValidResumeTemplateId,
  projectVerifiedPrintableReferences,
  reconcileResumePreferenceSave,
  RESUME_TEMPLATE_METADATA,
  sanitizeResumeExternalUrl,
  validateExtendedProfileApiEnvelope,
  validateReferencesApiEnvelope,
  validateResumePreferencesApiEnvelope,
} from './resumeBuilder.ts';

const BASE_LEGACY_PROFILE: Partial<GraduateProfile> = {
  id: 'INTERNAL_GRAD_ID_999',
  user_id: 'INTERNAL_USER_ID_888',
  full_name: 'Aisyah Binti Rahman',
  email: 'aisyah.stem@gmail.com',
  phone: '013-8824190',
  institution: 'Universiti Malaysia Sabah (UMS)',
  faculty: 'Faculty of Computing & Informatics',
  qualification_level: 'Bachelor Degree',
  programme: 'Software Engineering',
  graduation_year: 2026,
  transcript_status: 'Temporary / Provisional Transcript',
  technical_skills: ['C++', 'C#', '.NET', 'Node.js', 'MATLAB', 'AutoCAD'],
  practical_skills: ['System Testing & QA'],
  soft_skills: ['Team Collaboration'],
  fyp_title: 'Smart Solar Panel Fault Alert Web Platform',
  fyp_summary: 'Monitors inverter output anomalies.',
  fyp_not_applicable: false,
  internship_org: 'Sabah Digital Innovation Hub',
  internship_role: 'Web Application Intern',
  internship_summary: 'Built responsive internal reporting views.',
  internship_not_applicable: false,
  certifications: ['AWS Cloud Practitioner Essentials', 'OSHA Safety Awareness'],
  employment_status: 'Looking for STEM/TVET Job',
  employment_status_updated_at: '2026-12-01T02:30:00.000Z',
  preferred_field: 'Software Engineering',
  preferred_location: 'PREFERRED_ONLY_TAWAU_SENTINEL',
  availability: 'Immediate',
  experience_years: 'Less than 1 year (Internship)',
  expected_salary_rm: 3500,
  languages: ['Bahasa Melayu', 'English', 'Kadazandusun'],
  portfolio_url: 'https://aisyah-portfolio.example.com/',
  career_summary:
    'Software Engineering graduate from UMS focused on reliable web and embedded diagnostics.',
  account_consent: true,
  employer_preview_consent: true,
  completion_score: 94,
  updated_at: '2026-12-10T10:00:00.000Z',
};

describe('Step 5D — A. Template Registry & Metadata', () => {
  it('registers all 8 exact RESUME_TEMPLATE_IDS without duplicates or missing entries', () => {
    assert.equal(RESUME_TEMPLATE_METADATA.length, 8);
    const metaIds = RESUME_TEMPLATE_METADATA.map((m) => m.id);
    assert.deepEqual(metaIds, [...RESUME_TEMPLATE_IDS]);
    assert.equal(new Set(metaIds).size, 8);
    assert.equal(DEFAULT_RESUME_TEMPLATE_ID, 'ats_friendly');
  });

  it('validates template IDs and provides valid section orders and bilingual copy for all 8 templates', () => {
    const validSections = new Set<string>(RESUME_SECTION_IDS);
    for (const id of RESUME_TEMPLATE_IDS) {
      assert.equal(isValidResumeTemplateId(id), true);
      const meta = getResumeTemplateMetadata(id);
      assert.equal(meta.id, id);
      assert.equal(meta.defaultSectionOrder.length, RESUME_SECTION_IDS.length);
      for (const sec of meta.defaultSectionOrder) {
        assert.equal(validSections.has(sec), true, `Unknown section ${sec} in ${id}`);
      }
      assert.equal(new Set(meta.defaultSectionOrder).size, RESUME_SECTION_IDS.length);

      // Bilingual EN & BM metadata present and non-empty
      assert.ok(TRANSLATIONS.en.resumeBuilder.templates[id].name.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.templates[id].name.length > 0);
      assert.ok(TRANSLATIONS.en.resumeBuilder.templates[id].shortDesc.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.templates[id].shortDesc.length > 0);
      assert.ok(TRANSLATIONS.en.resumeBuilder.templates[id].context.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.templates[id].context.length > 0);
    }

    assert.equal(isValidResumeTemplateId('non_existent'), false);
    assert.equal(isValidResumeTemplateId(null), false);
  });

  it('enforces single-column ATS-safe design for ats_friendly and distinct structures across templates', () => {
    const ats = getResumeTemplateMetadata('ats_friendly');
    assert.equal(ats.layout, 'single_column');
    assert.equal(ats.atsSafe, true);

    const modern = getResumeTemplateMetadata('modern');
    const creative = getResumeTemplateMetadata('creative');
    assert.equal(modern.layout, 'two_column');
    assert.equal(creative.layout, 'two_column');

    // Fresh Graduate places education before experience; STEM places skills & projects before experience
    const freshOrder = getResumeTemplateMetadata('fresh_graduate').defaultSectionOrder;
    assert.ok(freshOrder.indexOf('education') < freshOrder.indexOf('experience'));

    const stemOrder = getResumeTemplateMetadata('stem_technical').defaultSectionOrder;
    assert.ok(stemOrder.indexOf('skills') < stemOrder.indexOf('experience'));
    assert.ok(stemOrder.indexOf('projects') < stemOrder.indexOf('experience'));

    // Creative places projects ahead of experience
    const creativeOrder = creative.defaultSectionOrder;
    assert.ok(creativeOrder.indexOf('projects') < creativeOrder.indexOf('experience'));
  });
});

describe('Step 5D — B. Normalised Resume Data & Legacy Compatibility', () => {
  it('handles legacy-only profiles cleanly without mutating inputs or falling back to preferred_location', () => {
    const profileSnapshot = JSON.stringify(BASE_LEGACY_PROFILE);
    const doc = buildSafeResumeDocumentData(BASE_LEGACY_PROFILE, null, 'en');

    assert.equal(JSON.stringify(BASE_LEGACY_PROFILE), profileSnapshot);
    assert.equal(doc.full_name, 'Aisyah Binti Rahman');
    assert.equal(doc.headline, 'Bachelor Degree in Software Engineering');
    // Strictly never falls back to preferred_location
    assert.equal(doc.current_location, '');
    assert.equal(doc.education.length, 1);
    assert.equal(doc.education[0].institution, 'Universiti Malaysia Sabah (UMS)');
    assert.equal(doc.work_experiences.length, 1);
    assert.equal(doc.work_experiences[0].organisation, 'Sabah Digital Innovation Hub');
    assert.equal(doc.projects.length, 1);
    assert.equal(doc.projects[0].title, 'Smart Solar Panel Fault Alert Web Platform');
    assert.equal(doc.certifications.length, 2);
    assert.equal(doc.links.length, 1);
    assert.equal(doc.links[0].url, 'https://aisyah-portfolio.example.com/');
    assert.deepEqual(doc.skills.technical, ['C++', 'C#', '.NET', 'Node.js', 'MATLAB', 'AutoCAD']);
  });

  it('merges full extended fields, deduplicates legacy internship/FYP/certifications, and preserves distinct items', () => {
    const extended: ExtendedGraduateProfileFields = {
      headline: 'Full-Stack Software & Embedded Systems Engineer',
      academic_stage: 'final_year_student',
      opportunity_preference: 'full_time',
      expected_graduation_month: '2027-06',
      current_location: 'Kota Kinabalu, Sabah',
      cgpa: 0,
      cgpa_scale: 4,
      linkedin_url: 'https://linkedin.com/in/aisyah-ums',
      github_url: 'https://github.com/aisyah-ums',
      other_links: [
        { id: 'lnk-1', label: 'Research Blog', url: 'https://blog.aisyah.my' },
        { id: 'lnk-bad', label: 'Bad JS', url: 'javascript:alert(1)' },
      ],
      additional_education: [
        {
          id: 'edu-dip',
          institution: 'Politeknik Kota Kinabalu',
          qualification: 'Diploma',
          programme: 'Electronic Engineering',
          start_month: '2020-07',
          end_month: '2023-05',
          is_current: false,
          cgpa: 3.78,
          cgpa_scale: 4,
          relevant_coursework: ['Microcontrollers', 'Digital Logic'],
          academic_honours: "Dean's List (5 Semesters)",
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
          description: 'Structured version of legacy internship.',
          highlights: ['Migrated 12 PostgreSQL tables with zero downtime.'],
        },
        {
          id: 'exp-2',
          organisation: 'Borneo Robotics Lab',
          position: 'Junior Embedded Developer',
          experience_type: 'part_time',
          location: 'UMS Campus',
          start_month: '2026-02',
          end_month: null,
          is_current: true,
          description: 'Developing telemetry firmware in C++.',
          highlights: ['Reduced sensor polling latency by 28%.'],
        },
      ],
      projects: [
        {
          id: 'proj-fyp',
          title: 'Smart Solar Panel Fault Alert Web Platform',
          role: 'Lead Developer',
          category: 'fyp',
          start_month: '2025-10',
          end_month: '2026-05',
          is_ongoing: false,
          description: 'Full structured FYP.',
          technologies: ['Node.js', 'React', 'PostgreSQL'],
          url: 'https://github.com/aisyah-ums/solar-fault-alert',
          highlights: ['Processed 10,000+ inverter telemetry rows.'],
        },
        {
          id: 'proj-2',
          title: 'Sabah Flood Telemetry Mesh',
          role: 'Hardware & Backend',
          category: 'hackathon',
          start_month: '2026-06',
          end_month: null,
          is_ongoing: true,
          description: 'LoRaWAN river gauge dashboard.',
          technologies: ['C++', 'MQTT'],
          url: 'data:text/html,evil',
          highlights: [],
        },
      ],
      activities_awards: [
        {
          id: 'act-1',
          title: 'UMS IEEE Student Branch',
          category: 'leadership',
          organisation: 'Universiti Malaysia Sabah',
          role: 'Vice Chairperson',
          start_month: '2024-09',
          end_month: '2025-08',
          is_ongoing: false,
          description: 'Organised Sabah STEM coding workshops.',
          achievement: 'Best Student Chapter 2025',
        },
      ],
      detailed_certifications: [
        {
          id: 'cert-aws',
          name: 'AWS Cloud Practitioner Essentials',
          issuer: 'Amazon Web Services',
          issue_month: '2026-03',
          expiry_month: '2029-03',
          credential_id: 'SENSITIVE_CRED_ID_XYZ123',
          credential_url: 'https://aws.amazon.com/verification/demo',
        },
      ],
    };

    const doc = buildSafeResumeDocumentData(BASE_LEGACY_PROFILE, extended, 'en');

    assert.equal(doc.headline, 'Full-Stack Software & Embedded Systems Engineer');
    assert.equal(doc.current_location, 'Kota Kinabalu, Sabah');
    assert.equal(doc.is_current_student, true);
    assert.equal(doc.expected_graduation_month, '2027-06');

    // Primary education retains 0 CGPA properly (never treated as falsy/null)
    assert.equal(doc.education.length, 2);
    assert.equal(doc.education[0].is_primary, true);
    assert.equal(doc.education[0].cgpa, 0);
    assert.equal(doc.education[0].cgpa_scale, 4);
    assert.equal(formatCgpaDisplay(doc.education[0].cgpa, doc.education[0].cgpa_scale, 'en'), 'CGPA: 0.00 / 4.00');
    assert.equal(formatEducationTimeline(doc.education[0], 'en'), 'Expected Graduation: Jun 2027');
    assert.equal(formatEducationTimeline(doc.education[0], 'bm'), 'Jangkaan Tamat Pengajian: Jun 2027');

    // Work experience deduplicated & sorted (current role first)
    assert.equal(doc.work_experiences.length, 2);
    assert.equal(doc.work_experiences[0].id, 'exp-2');
    assert.equal(doc.work_experiences[0].is_current, true);
    assert.equal(doc.work_experiences[1].id, 'exp-1');

    // Projects deduplicated & sorted (ongoing first); invalid data: URL stripped
    assert.equal(doc.projects.length, 2);
    assert.equal(doc.projects[0].id, 'proj-2');
    assert.equal(doc.projects[0].url, '');
    assert.equal(doc.projects[1].id, 'proj-fyp');
    assert.equal(doc.projects[1].url, 'https://github.com/aisyah-ums/solar-fault-alert');

    // Certifications deduplicated: AWS detailed + OSHA legacy = 2 total, credential_id omitted
    assert.equal(doc.certifications.length, 2);
    const awsCert = doc.certifications.find((c) => c.name === 'AWS Cloud Practitioner Essentials');
    assert.ok(awsCert);
    assert.equal('credential_id' in awsCert, false);

    // Links validated: Portfolio + LinkedIn + GitHub + Research Blog (javascript: rejected)
    assert.equal(doc.links.length, 4);
    assert.equal(doc.links.some((l) => l.url.includes('javascript')), false);
  });
});

describe('Step 5D — C. Privacy & Sensitive Field Exclusion', () => {
  it('never leaks private references, photo paths, preferences, internal IDs, consent flags, or credential IDs', () => {
    const hostileCombined = {
      ...BASE_LEGACY_PROFILE,
      password_hash: 'SECRET_PASSWORD_HASH_999',
      profile_photo_path: 'private-bucket/SECRET_PHOTO_PATH.jpg',
      resume_preferences: { template_id: 'executive', accent_sentinel: 'SECRET_PREF_TOKEN' },
      professional_references: [
        {
          id: 'ref-1',
          name: 'REFEREE_SECRET_NAME_PROF_ZAIN',
          position: 'Professor',
          organisation: 'UMS',
          relationship: 'FYP Supervisor',
          email: 'referee.secret@ums.edu.my',
          phone: '019-9998887',
          consent_attested: true,
          consent_attested_at: '2026-12-01T00:00:00.000Z',
        },
      ],
    } as Partial<GraduateProfile>;

    const extendedWithCredId: ExtendedGraduateProfileFields = {
      detailed_certifications: [
        {
          id: 'c1',
          name: 'ISO 9001 Auditor',
          issuer: 'SIRIM',
          issue_month: '2025-05',
          expiry_month: null,
          credential_id: 'SECRET_CREDENTIAL_IDENTIFIER_555',
          credential_url: '',
        },
      ],
    };

    const doc = buildSafeResumeDocumentData(hostileCombined, extendedWithCredId, 'en');
    const serialized = JSON.stringify(doc);

    assert.deepEqual(doc.references, []);
    const forbiddenSentinels = [
      'REFEREE_SECRET_NAME_PROF_ZAIN',
      'referee.secret@ums.edu.my',
      '019-9998887',
      'SECRET_PHOTO_PATH',
      'SECRET_PREF_TOKEN',
      'SECRET_PASSWORD_HASH_999',
      'INTERNAL_GRAD_ID_999',
      'INTERNAL_USER_ID_888',
      'PREFERRED_ONLY_TAWAU_SENTINEL',
      'SECRET_CREDENTIAL_IDENTIFIER_555',
      'completion_score',
      'account_consent',
      'employer_preview_consent',
      'expected_salary_rm',
    ];
    for (const sentinel of forbiddenSentinels) {
      assert.equal(
        serialized.includes(sentinel),
        false,
        `Forbidden sentinel leaked into resume document: ${sentinel}`
      );
    }
  });
});

describe('Step 5D — D. Formatting, Empty Sections, Bilingual & Edge Cases', () => {
  it('omits empty sections cleanly and handles completely empty profiles safely', () => {
    const emptyDoc = buildSafeResumeDocumentData({}, {}, 'en');
    assert.equal(emptyDoc.hasAnyProfileContent, false);
    for (const sec of RESUME_SECTION_IDS) {
      assert.equal(hasResumeSectionContent(emptyDoc, sec), false);
    }

    const minimalDoc = buildSafeResumeDocumentData(
      {
        full_name: 'Muhammad Danial Bin Mohd Razak Al-Habsyi',
        email: 'danial@example.com',
        institution: 'UMS',
        programme: 'Civil Engineering',
      },
      null,
      'en'
    );
    const atsOrder = getResumeTemplateMetadata('ats_friendly').defaultSectionOrder;
    const visible = getVisibleResumeSections(minimalDoc, atsOrder);
    assert.deepEqual(visible, ['education', 'references']);
    assert.equal(visible.includes('experience'), false);
    assert.equal(visible.includes('summary'), false);
    assert.equal(visible.includes('projects'), false);
  });

  it('formats EN and BM dates, incomplete ranges, CGPA, certification dates, and safe URLs', () => {
    assert.equal(formatResumeYearMonth('2026-05', 'en'), 'May 2026');
    assert.equal(formatResumeYearMonth('2026-05', 'bm'), 'Mei 2026');
    assert.equal(formatResumeYearMonth('2026-08', 'bm'), 'Ogo 2026');
    assert.equal(formatResumeYearMonth('2026-12', 'bm'), 'Dis 2026');
    assert.equal(formatResumeYearMonth('', 'en'), '');

    assert.equal(formatResumeDateRange('2025-01', '', true, 'en', 'present'), 'Jan 2025 – Present');
    assert.equal(formatResumeDateRange('2025-01', '', true, 'bm', 'present'), 'Jan 2025 – Kini');
    assert.equal(
      formatResumeDateRange('2026-03', '', true, 'bm', 'ongoing'),
      'Mac 2026 – Sedang Berlangsung'
    );
    assert.equal(formatResumeDateRange('', '2026-06', false, 'en'), 'Jun 2026');
    assert.equal(formatResumeDateRange('', '', false, 'en'), '');

    assert.equal(formatCgpaDisplay(null, 4, 'en'), '');
    assert.equal(formatCgpaDisplay(3.85, 4, 'bm'), 'PNGK: 3.85 / 4.00');
    assert.equal(formatCgpaDisplay(0, 4, 'en'), 'CGPA: 0.00 / 4.00');

    assert.equal(
      formatCertificationDates(
        {
          id: 'c1',
          name: 'Cert',
          issuer: 'Org',
          issue_month: '2025-10',
          expiry_month: '2028-10',
          credential_url: '',
          displayUrl: '',
        },
        'bm'
      ),
      'Dikeluarkan Okt 2025 · Tamat tempoh Okt 2028'
    );

    assert.equal(sanitizeResumeExternalUrl('https://github.com/user/repo/'), 'https://github.com/user/repo/');
    assert.equal(formatResumeDisplayUrl('https://github.com/user/repo/'), 'github.com/user/repo');
    assert.equal(sanitizeResumeExternalUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeResumeExternalUrl('data:text/html;base64,PHNjcmlwdD4='), '');
    assert.equal(sanitizeResumeExternalUrl('not a url'), '');
  });

  it('handles Unicode names, very long text, and multi-entry sorting deterministically', () => {
    const longText = 'A'.repeat(400);
    const doc = buildSafeResumeDocumentData(
      {
        full_name: 'Siti Nurhaliza Binti Mohd Shukri — 沙巴大学',
        career_summary: longText,
        technical_skills: ['C++', 'C#', '.NET', 'Node.js', 'MATLAB', 'AutoCAD', 'PLC / SCADA'],
      },
      {
        work_experiences: [
          {
            id: 'undated',
            organisation: 'Undated Org',
            position: 'Assistant',
            experience_type: 'part_time',
            location: '',
            start_month: '',
            end_month: null,
            is_current: false,
            description: '',
            highlights: [],
          },
          {
            id: 'older',
            organisation: 'Older Org',
            position: 'Intern',
            experience_type: 'internship',
            location: '',
            start_month: '2023-06',
            end_month: '2023-09',
            is_current: false,
            description: '',
            highlights: [],
          },
          {
            id: 'newer',
            organisation: 'Newer Org',
            position: 'Engineer',
            experience_type: 'full_time',
            location: '',
            start_month: '2025-01',
            end_month: '2026-01',
            is_current: false,
            description: '',
            highlights: [],
          },
        ],
      },
      'en'
    );

    assert.equal(doc.full_name, 'Siti Nurhaliza Binti Mohd Shukri — 沙巴大学');
    assert.equal(doc.career_summary.length, 400);
    assert.deepEqual(
      doc.work_experiences.map((e) => e.id),
      ['newer', 'older', 'undated']
    );
  });
});

describe('Step 5D Final Safeguards — VAL-5D-001: Strict Resume URL Validation', () => {
  it('accepts legitimate HTTP/HTTPS links and rejects localhost, credentials, unsafe schemes, and malformed hosts', () => {
    // Valid URLs preserved
    assert.equal(sanitizeResumeExternalUrl('https://example.com'), 'https://example.com/');
    assert.equal(
      sanitizeResumeExternalUrl('https://github.com/aisyah-sabah/solar-alert'),
      'https://github.com/aisyah-sabah/solar-alert'
    );
    assert.equal(
      sanitizeResumeExternalUrl('https://www.linkedin.com/in/aisyah-rahman-ums'),
      'https://www.linkedin.com/in/aisyah-rahman-ums'
    );
    assert.equal(
      sanitizeResumeExternalUrl('https://aws.amazon.com/verification/demo?id=123'),
      'https://aws.amazon.com/verification/demo?id=123'
    );
    assert.equal(
      sanitizeResumeExternalUrl('http://portfolio.ums-student.my/projects'),
      'http://portfolio.ums-student.my/projects'
    );
    // Bare domain normalised via validatePortfolioUrl
    assert.equal(
      sanitizeResumeExternalUrl('linkedin.com/in/aisyah-sabah'),
      'https://linkedin.com/in/aisyah-sabah'
    );

    // Explicitly rejected unsafe / invalid URLs (fictional credentials only)
    const rejectedInputs = [
      'https://localhost/foo',
      'http://localhost:3000/profile',
      'https://sub.localhost/foo',
      'https://mydevice.local/resume',
      'http://127.0.0.1/test',
      'http://[::1]/test',
      'http://x',
      'https://user:password@example.com',
      'https://demo-user:demo-pass@example.com/path',
      'https://demo-user@example.com',
      'javascript:alert(1)',
      'JAVASCRIPT:void(0)',
      'data:text/html,example',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'ftp://example.com/file.pdf',
      'https://bad..host.com',
      'https://-bad.example.com',
      'https://example.com/with space',
      'https://example.c',
      'not-a-valid-url',
      '',
    ];

    for (const input of rejectedInputs) {
      assert.equal(
        sanitizeResumeExternalUrl(input),
        '',
        `Expected unsafe/malformed URL to be rejected: ${input}`
      );
    }
  });

  it('applies safe URL filtering consistently across profile links, projects, and certifications without mutating inputs', () => {
    const profileInput: Partial<GraduateProfile> = {
      full_name: 'Nurul Aina',
      portfolio_url: 'https://user:password@example.com',
    };
    const extendedInput: ExtendedGraduateProfileFields = {
      linkedin_url: 'https://linkedin.com/in/nurul-aina-ums',
      github_url: 'https://localhost/foo',
      other_links: [
        { id: 'l1', label: 'Good Site', url: 'https://example.com/work' },
        { id: 'l2', label: 'Short Bad', url: 'http://x' },
        { id: 'l3', label: 'Data Bad', url: 'data:text/html,example' },
      ],
      projects: [
        {
          id: 'p1',
          title: 'Safe Project',
          role: 'Author',
          category: 'personal',
          start_month: '2026-01',
          end_month: null,
          is_ongoing: true,
          description: 'Desc',
          technologies: ['TypeScript'],
          url: 'https://example.com/project',
          highlights: [],
        },
        {
          id: 'p2',
          title: 'Unsafe Project',
          role: 'Author',
          category: 'personal',
          start_month: '2026-01',
          end_month: null,
          is_ongoing: false,
          description: 'Desc',
          technologies: [],
          url: 'https://user:password@example.com/repo',
          highlights: [],
        },
      ],
      detailed_certifications: [
        {
          id: 'c1',
          name: 'Valid Cert',
          issuer: 'Org',
          issue_month: '2025-06',
          expiry_month: null,
          credential_id: '',
          credential_url: 'https://example.com/cert',
        },
        {
          id: 'c2',
          name: 'Unsafe Cert',
          issuer: 'Org',
          issue_month: '2025-05',
          expiry_month: null,
          credential_id: '',
          credential_url: 'javascript:alert(1)',
        },
      ],
    };

    const snapProfile = JSON.stringify(profileInput);
    const snapExtended = JSON.stringify(extendedInput);
    const doc = buildSafeResumeDocumentData(profileInput, extendedInput, 'en');

    assert.equal(JSON.stringify(profileInput), snapProfile);
    assert.equal(JSON.stringify(extendedInput), snapExtended);

    assert.deepEqual(
      doc.links.map((l) => l.url),
      ['https://linkedin.com/in/nurul-aina-ums', 'https://example.com/work']
    );
    assert.equal(doc.projects.find((p) => p.id === 'p1')?.url, 'https://example.com/project');
    assert.equal(doc.projects.find((p) => p.id === 'p2')?.url, '');
    assert.equal(
      doc.certifications.find((c) => c.id === 'c1')?.credential_url,
      'https://example.com/cert'
    );
    assert.equal(doc.certifications.find((c) => c.id === 'c2')?.credential_url, '');
  });
});

describe('Step 5D Final Safeguards — DATA-5D-001: Accurate Graduation Timeline Resolution', () => {
  it('prioritises completed graduation_year over stale expected_graduation_month for fresh graduates and experienced alumni', () => {
    // Exact reproduced scenario: fresh_graduate + graduation_year 2024 + stale expected_graduation_month 2027-06
    const freshProfile: Partial<GraduateProfile> = {
      full_name: 'Hafiz Azman',
      institution: 'Universiti Malaysia Sabah (UMS)',
      programme: 'Mechanical Engineering',
      qualification_level: 'Bachelor Degree',
      graduation_year: 2024,
      transcript_status: 'Official Transcript Available',
    };
    const freshExt: ExtendedGraduateProfileFields = {
      academic_stage: 'fresh_graduate',
      expected_graduation_month: '2027-06',
    };

    // Check normalizeProfileForResume directly does not copy stale expected_graduation_month into end_month
    const norm = normalizeProfileForResume({ ...freshProfile, ...freshExt }, null);
    assert.equal(norm.education[0].is_current, false);
    assert.equal(norm.education[0].end_month, null);

    const docEn = buildSafeResumeDocumentData(freshProfile, freshExt, 'en');
    const docBm = buildSafeResumeDocumentData(freshProfile, freshExt, 'bm');
    assert.equal(docEn.is_current_student, false);
    assert.equal(docEn.education[0].timeline_status, 'completed');
    assert.equal(formatEducationTimeline(docEn.education[0], 'en'), 'Class of 2024');
    assert.equal(formatEducationTimeline(docBm.education[0], 'bm'), 'Kohort 2024');
    assert.equal(formatEducationTimeline(docEn.education[0], 'en').includes('2027'), false);

    // Experienced alumni with stale expected_graduation_month
    const alumniDoc = buildSafeResumeDocumentData(
      { ...freshProfile, graduation_year: 2021 },
      { academic_stage: 'experienced_alumni', expected_graduation_month: '2026-10' },
      'en'
    );
    assert.equal(alumniDoc.is_current_student, false);
    assert.equal(alumniDoc.education[0].timeline_status, 'completed');
    assert.equal(formatEducationTimeline(alumniDoc.education[0], 'en'), 'Class of 2021');

    // Fresh graduate with missing graduation_year and stale expected_graduation_month must NOT assert completion in 2027
    const missingGradYearDoc = buildSafeResumeDocumentData(
      { ...freshProfile, graduation_year: undefined },
      { academic_stage: 'fresh_graduate', expected_graduation_month: '2027-06' },
      'en'
    );
    assert.equal(formatEducationTimeline(missingGradYearDoc.education[0], 'en'), '');
  });

  it('displays expected graduation clearly for current students (active_student & final_year_student)', () => {
    const studentProfile: Partial<GraduateProfile> = {
      full_name: 'Siti Aisyah',
      institution: 'UMS',
      programme: 'Data Science',
      qualification_level: 'Bachelor Degree',
      graduation_year: 2027,
      transcript_status: 'Final-Year Student (In Progress)',
    };

    const finalYearEn = buildSafeResumeDocumentData(
      studentProfile,
      { academic_stage: 'final_year_student', expected_graduation_month: '2027-06' },
      'en'
    );
    const finalYearBm = buildSafeResumeDocumentData(
      studentProfile,
      { academic_stage: 'final_year_student', expected_graduation_month: '2027-06' },
      'bm'
    );
    assert.equal(finalYearEn.is_current_student, true);
    assert.equal(finalYearEn.education[0].timeline_status, 'current');
    assert.equal(formatEducationTimeline(finalYearEn.education[0], 'en'), 'Expected Graduation: Jun 2027');
    assert.equal(
      formatEducationTimeline(finalYearBm.education[0], 'bm'),
      'Jangkaan Tamat Pengajian: Jun 2027'
    );

    // Active student with no dates at all -> In Progress (never invents a date)
    const activeNoDate = buildSafeResumeDocumentData(
      { full_name: 'Adam', institution: 'UMS', programme: 'Physics' },
      { academic_stage: 'active_student', expected_graduation_month: null },
      'en'
    );
    assert.equal(activeNoDate.is_current_student, true);
    assert.equal(formatEducationTimeline(activeNoDate.education[0], 'en'), 'In Progress');
    assert.equal(
      formatEducationTimeline(activeNoDate.education[0], 'bm'),
      'Sedang Mengikuti Pengajian'
    );
  });

  it('handles continuing_studies, legacy null academic_stage, and conflicting stage/transcript safely with neutral wording', () => {
    // 1. Continuing studies with expected graduation month only -> current
    const contCurrent = buildSafeResumeDocumentData(
      { full_name: 'Farah', institution: 'UMS', programme: 'MSc AI' },
      { academic_stage: 'continuing_studies', expected_graduation_month: '2028-05' },
      'en'
    );
    assert.equal(formatEducationTimeline(contCurrent.education[0], 'en'), 'Expected Graduation: May 2028');
    assert.equal(
      formatEducationTimeline(contCurrent.education[0], 'bm'),
      'Jangkaan Tamat Pengajian: Mei 2028'
    );

    // 2. Continuing studies with both completed graduation_year and expected_graduation_month -> neutral year (not asserting 2028 completion)
    const contBoth = buildSafeResumeDocumentData(
      { full_name: 'Farah', institution: 'UMS', programme: 'Computer Science', graduation_year: 2024 },
      { academic_stage: 'continuing_studies', expected_graduation_month: '2028-05' },
      'en'
    );
    assert.equal(contBoth.education[0].timeline_status, 'ambiguous');
    assert.equal(formatEducationTimeline(contBoth.education[0], 'en'), '2024');

    // 3. Legacy profile with null academic_stage + Official Transcript -> completed graduation_year
    const legacyCompleted = buildSafeResumeDocumentData(
      {
        full_name: 'Daniel',
        institution: 'UMS',
        programme: 'Industrial Physics',
        graduation_year: 2025,
        transcript_status: 'Official Transcript Available',
      },
      { academic_stage: null, expected_graduation_month: '2027-06' },
      'en'
    );
    assert.equal(legacyCompleted.education[0].timeline_status, 'completed');
    assert.equal(formatEducationTimeline(legacyCompleted.education[0], 'en'), 'Class of 2025');

    // 4. Legacy profile with null academic_stage + empty transcript_status + graduation_year -> conservative neutral year
    const legacyNeutral = buildSafeResumeDocumentData(
      {
        full_name: 'Daniel',
        institution: 'UMS',
        programme: 'Industrial Physics',
        graduation_year: 2025,
        transcript_status: '',
      },
      { academic_stage: null },
      'en'
    );
    assert.equal(legacyNeutral.education[0].timeline_status, 'ambiguous');
    assert.equal(formatEducationTimeline(legacyNeutral.education[0], 'en'), '2025');

    // 5. Conflicting: academic_stage fresh_graduate + legacy Final-Year Student (In Progress)
    const conflictFresh = buildSafeResumeDocumentData(
      {
        full_name: 'Ivan',
        institution: 'KV Sandakan',
        programme: 'Electrical Technology',
        graduation_year: 2024,
        transcript_status: 'Final-Year Student (In Progress)',
      },
      { academic_stage: 'fresh_graduate', expected_graduation_month: '2027-06' },
      'en'
    );
    assert.equal(conflictFresh.education[0].timeline_status, 'ambiguous');
    assert.equal(conflictFresh.is_current_student, false);
    assert.equal(formatEducationTimeline(conflictFresh.education[0], 'en'), '2024');

    // 6. Conflicting: academic_stage final_year_student + Official Transcript Available
    const conflictStudent = buildSafeResumeDocumentData(
      {
        full_name: 'Mei Ling',
        institution: 'UMS',
        programme: 'Biotechnology',
        graduation_year: 2026,
        transcript_status: 'Official Transcript Available',
      },
      { academic_stage: 'final_year_student', expected_graduation_month: '2027-06' },
      'en'
    );
    assert.equal(conflictStudent.education[0].timeline_status, 'ambiguous');
    assert.equal(conflictStudent.is_current_student, false);
    assert.equal(formatEducationTimeline(conflictStudent.education[0], 'en'), '2026');
  });
});

describe('Step 5E — A & B. Canonical Defaults, Design Tokens, Strict Write Validation & ATS Constraints', () => {
  it('provides single-source canonical defaults and reconciled getDefaultResumePreferences for all 8 templates', () => {
    for (const tpl of RESUME_TEMPLATE_IDS) {
      const def = createCanonicalDefaultPreferences(tpl, 'en');
      const fromFoundation = getDefaultResumePreferences(tpl);
      assert.deepEqual(fromFoundation, def);

      const spec = RESUME_TEMPLATE_DEFAULTS[tpl];
      assert.equal(def.schema_version, 1);
      assert.equal(def.template_id, tpl);
      assert.equal(def.layout, spec.layout);
      assert.equal(def.color_theme, spec.color_theme);
      assert.equal(def.font_preset, spec.font_preset);
      assert.deepEqual(def.section_order, [...spec.defaultSectionOrder]);
      assert.equal(def.page_size, 'A4');
      assert.equal(def.spacing, 'standard');
      assert.equal(def.language, 'en');
      assert.equal(def.reference_display_mode, 'upon_request');
      assert.equal(def.show_photo, false);
      assert.equal(def.show_sahara_branding, false);
      for (const sec of RESUME_SECTION_IDS) {
        assert.equal(def.section_visibility[sec], true);
      }
    }

    // All 6 colour themes, 5 font presets, 3 spacing presets, 2 page sizes have complete tokens & EN/BM labels
    for (const theme of RESUME_COLOR_THEMES) {
      assert.ok(RESUME_COLOR_THEME_TOKENS[theme].primary.startsWith('#'));
      assert.ok(TRANSLATIONS.en.resumeBuilder.colorThemes[theme].name.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.colorThemes[theme].name.length > 0);
    }
    for (const font of RESUME_FONT_PRESETS) {
      assert.ok(RESUME_FONT_PRESET_TOKENS[font].fontFamily.length > 0);
      assert.ok(TRANSLATIONS.en.resumeBuilder.fontPresets[font].name.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.fontPresets[font].name.length > 0);
    }
    for (const spacing of RESUME_SPACING_PRESETS) {
      assert.ok(RESUME_SPACING_TOKENS[spacing].sheetPadY.length > 0);
      assert.ok(TRANSLATIONS.en.resumeBuilder.spacings[spacing].name.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.spacings[spacing].name.length > 0);
    }
    for (const size of RESUME_PAGE_SIZES) {
      assert.ok(RESUME_PAGE_SIZE_TOKENS[size].cssPageSize.length > 0);
      assert.ok(TRANSLATIONS.en.resumeBuilder.pageSizes[size].name.length > 0);
      assert.ok(TRANSLATIONS.bm.resumeBuilder.pageSizes[size].name.length > 0);
    }
  });

  it('rejects null/empty, unknown keys, future schema_version, show_photo=true, incomplete sections, and ATS bypasses on strict write', () => {
    const validClassic = createCanonicalDefaultPreferences('classic', 'en');
    assert.equal(validateResumePreferencesForWrite(validClassic).valid, true);

    assert.equal(validateResumePreferencesForWrite(null).valid, false);
    assert.equal(validateResumePreferencesForWrite({}).valid, false);
    assert.equal(validateResumePreferencesForWrite({ ...validClassic, schema_version: 2 }).valid, false);
    assert.equal(validateResumePreferencesForWrite({ ...validClassic, schema_version: 0 }).valid, false);
    assert.equal(validateResumePreferencesForWrite({ ...validClassic, show_photo: true }).valid, false);

    // Unknown property rejected without echoing the untrusted property name
    const withUnknown = validateResumePreferencesForWrite({
      ...validClassic,
      evil_untrusted_prop_999: 'x',
    });
    assert.equal(withUnknown.valid, false);
    assert.equal(withUnknown.error?.includes('evil_untrusted_prop_999'), false);

    // Missing or duplicate section_order / incomplete section_visibility rejected
    assert.equal(
      validateResumePreferencesForWrite({
        ...validClassic,
        section_order: validClassic.section_order.slice(0, 8),
      }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesForWrite({
        ...validClassic,
        section_visibility: { summary: true },
      }).valid,
      false
    );

    // ATS-Friendly bypass attempts rejected server-side
    const validAts = createCanonicalDefaultPreferences('ats_friendly', 'en');
    assert.equal(validateResumePreferencesForWrite(validAts).valid, true);
    assert.equal(
      validateResumePreferencesForWrite({ ...validAts, layout: 'two_column' }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesForWrite({ ...validAts, color_theme: 'navy_teal' }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesForWrite({ ...validAts, show_sahara_branding: true }).valid,
      false
    );
    // Allowed ATS changes (font, page_size, spacing, language, section visibility/order, references)
    assert.equal(
      validateResumePreferencesForWrite({
        ...validAts,
        font_preset: 'system_sans',
        page_size: 'Letter',
        spacing: 'compact',
        language: 'bm',
      }).valid,
      true
    );
  });

  it('classifies stored preferences honestly as default, saved, future_version, or recovered without throwing', () => {
    assert.equal(inspectStoredResumePreferences(null, 'en').status, 'default');
    assert.equal(inspectStoredResumePreferences({}, 'bm').status, 'default');
    assert.equal(inspectStoredResumePreferences({}, 'bm').preferences.language, 'bm');

    const saved = createCanonicalDefaultPreferences('modern', 'bm');
    assert.equal(inspectStoredResumePreferences(saved, 'en').status, 'saved');

    const future = inspectStoredResumePreferences(
      { schema_version: 2, template_id: 'executive', language: 'bm', future_v2_key: true },
      'en'
    );
    assert.equal(future.status, 'future_version');
    assert.equal(future.storedSchemaVersion, 2);
    assert.equal(future.preferences.template_id, 'executive');
    assert.equal(future.preferences.show_photo, false);

    // Corrupted partial stored data recovers safely and forces show_photo=false
    const recovered = inspectStoredResumePreferences(
      { template_id: 'creative', color_theme: 'invalid_color', show_photo: true },
      'en'
    );
    assert.equal(recovered.status, 'recovered');
    assert.equal(recovered.preferences.template_id, 'creative');
    assert.equal(recovered.preferences.color_theme, RESUME_TEMPLATE_DEFAULTS.creative.color_theme);
    assert.equal(recovered.preferences.show_photo, false);

    // normalizeResumePreferences also never returns show_photo: true
    assert.equal(normalizeResumePreferences({ show_photo: true }).show_photo, false);
  });
});

describe('Step 5E — E & F. Template Switching, Effective Resolution, Layout Planning & CSS Vars', () => {
  it('switches templates cleanly while preserving user language, page_size, spacing, visibility, and enforcing ATS clamps', () => {
    const start = createCanonicalDefaultPreferences('classic', 'bm');
    const customised = {
      ...start,
      page_size: 'Letter' as const,
      spacing: 'relaxed' as const,
      show_sahara_branding: true,
      section_visibility: { ...start.section_visibility, activities_awards: false },
    };

    const switchedModern = applyTemplateSwitch(customised, 'modern');
    assert.equal(switchedModern.template_id, 'modern');
    assert.equal(switchedModern.layout, 'two_column');
    assert.equal(switchedModern.color_theme, RESUME_TEMPLATE_DEFAULTS.modern.color_theme);
    assert.equal(switchedModern.language, 'bm');
    assert.equal(switchedModern.page_size, 'Letter');
    assert.equal(switchedModern.spacing, 'relaxed');
    assert.equal(switchedModern.show_sahara_branding, true);
    assert.equal(switchedModern.section_visibility.activities_awards, false);

    // Switching to ATS clamps layout, color_theme, branding, and photo
    const switchedAts = applyTemplateSwitch(switchedModern, 'ats_friendly');
    assert.equal(switchedAts.layout, 'single_column');
    assert.equal(switchedAts.color_theme, 'charcoal_mono');
    assert.equal(switchedAts.show_sahara_branding, false);
    assert.equal(switchedAts.show_photo, false);
    assert.equal(switchedAts.language, 'bm');
    assert.equal(switchedAts.page_size, 'Letter');

    const resolved = resolveEffectiveResumePreferences({
      ...switchedModern,
      template_id: 'ats_friendly',
      layout: 'two_column',
      color_theme: 'forest_emerald',
      show_sahara_branding: true,
      show_photo: true,
    });
    assert.equal(resolved.atsRestricted, true);
    assert.equal(resolved.effective.layout, 'single_column');
    assert.equal(resolved.effective.color_theme, 'charcoal_mono');
    assert.equal(resolved.effective.show_sahara_branding, false);
    assert.equal(resolved.effective.show_photo, false);
  });

  it('plans single-column and two-column sections with zero duplication and preserved relative order', () => {
    const prefsTwoCol = createCanonicalDefaultPreferences('modern', 'en');
    const customOrder = [
      'projects',
      'languages',
      'experience',
      'certifications',
      'education',
      'skills',
      'summary',
      'activities_awards',
      'references',
    ] as const;

    const plan = planResumeLayoutSections(
      { ...prefsTwoCol, section_order: [...customOrder] },
      [...customOrder]
    );
    assert.deepEqual(plan.sidebarSections, ['languages', 'certifications', 'skills']);
    assert.deepEqual(plan.primarySections, [
      'projects',
      'experience',
      'education',
      'summary',
      'activities_awards',
      'references',
    ]);
    // Union equals all 9 sections with zero duplicates
    const combined = [...plan.primarySections, ...plan.sidebarSections];
    assert.equal(combined.length, 9);
    assert.equal(new Set(combined).size, 9);

    // Single-column puts all visible sections in primary in exact custom order
    const singlePlan = planResumeLayoutSections(
      { ...prefsTwoCol, layout: 'single_column', section_order: [...customOrder] },
      [...customOrder]
    );
    assert.deepEqual(singlePlan.primarySections, [...customOrder]);
    assert.deepEqual(singlePlan.sidebarSections, []);

    // CSS variable map contains strictly allowlisted tokens (no raw CSS injection)
    const vars = buildResumeDocumentCssVars(prefsTwoCol);
    assert.equal(vars['--r-primary'], RESUME_COLOR_THEME_TOKENS[prefsTwoCol.color_theme].primary);
    assert.equal(vars['--r-accent'], RESUME_COLOR_THEME_TOKENS[prefsTwoCol.color_theme].accent);
  });
});

describe('Step 5E — G & H. Verified Reference Projection, Envelope Validation & Async Save Reconciliation', () => {
  it('projects only consent-attested references with valid timestamps and strips consent metadata', () => {
    const rawRefs: ProfessionalReferenceEntry[] = [
      {
        id: 'ref-valid',
        name: 'Prof. Madya Dr. Lim Wei Jie',
        position: 'Senior Lecturer',
        organisation: 'Universiti Malaysia Sabah',
        relationship: 'FYP Supervisor',
        email: 'lim.fictional@example.invalid',
        phone: '088-0000101',
        consent_attested: true,
        consent_attested_at: '2026-12-10T08:00:00.000Z',
      },
      {
        id: 'ref-no-consent',
        name: 'Unconsented Referee',
        position: 'Manager',
        organisation: 'Test Co',
        relationship: 'Supervisor',
        email: 'no.consent@example.invalid',
        phone: '088-0000102',
        consent_attested: false,
        consent_attested_at: '2026-12-10T08:00:00.000Z',
      },
      {
        id: 'ref-no-timestamp',
        name: 'Missing Timestamp Referee',
        position: 'Lead',
        organisation: 'Test Co',
        relationship: 'Supervisor',
        email: 'no.ts@example.invalid',
        phone: '088-0000103',
        consent_attested: true,
        consent_attested_at: '',
      },
      {
        id: 'ref-no-contact',
        name: 'No Contact Referee',
        position: 'Lead',
        organisation: 'Test Co',
        relationship: 'Supervisor',
        email: '',
        phone: '',
        consent_attested: true,
        consent_attested_at: '2026-12-10T08:00:00.000Z',
      },
    ];

    const { printable, excludedCount } = projectVerifiedPrintableReferences(rawRefs);
    assert.equal(printable.length, 1);
    assert.equal(excludedCount, 3);
    assert.equal(printable[0].name, 'Prof. Madya Dr. Lim Wei Jie');
    assert.equal('consent_attested' in printable[0], false);
    assert.equal('consent_attested_at' in printable[0], false);
    assert.equal(JSON.stringify(printable).includes('2026-12-10T08:00:00.000Z'), false);
  });

  it('validates extended, preferences, and references API envelopes strictly (Section 28)', () => {
    assert.equal(validateExtendedProfileApiEnvelope({ extended: { headline: 'Engineer' } }).valid, true);
    assert.equal(validateExtendedProfileApiEnvelope({ extended: { unknown_key: 1 } }).valid, false);
    assert.equal(validateExtendedProfileApiEnvelope({ other: {} }).valid, false);

    const validPrefs = createCanonicalDefaultPreferences('classic', 'en');
    assert.equal(
      validateResumePreferencesApiEnvelope({
        preferences: validPrefs,
        status: 'saved',
        stored_schema_version: 1,
        updated_at: '2026-12-20T00:00:00.000Z',
      }).valid,
      true
    );
    assert.equal(
      validateResumePreferencesApiEnvelope({
        preferences: validPrefs,
        status: 'saved',
        stored_schema_version: 1,
        updated_at: null,
        profile_photo_path: 'secret/photo.jpg',
      }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesApiEnvelope({
        preferences: validPrefs,
        status: 'bogus',
        stored_schema_version: 1,
        updated_at: null,
      }).valid,
      false
    );

    assert.equal(
      validateReferencesApiEnvelope({
        references: [],
        updated_at: null,
      }).valid,
      true
    );
    assert.equal(
      validateReferencesApiEnvelope({
        references: [{ name: 'Bad', consent_attested: false }],
        updated_at: null,
      }).valid,
      false
    );
    assert.equal(
      validateReferencesApiEnvelope({
        references: [],
        updated_at: null,
        extra_secret: 'nope',
      }).valid,
      false
    );
  });

  it('reconciles delayed preference saves without discarding newer user edits made during in-flight PATCH', () => {
    const submitted = createCanonicalDefaultPreferences('modern', 'en');
    const serverCanonical = { ...submitted };
    const newerUserDraft = { ...submitted, spacing: 'compact' as const, page_size: 'Letter' as const };

    // Case 1: No newer edits -> clean saved state
    const clean = reconcileResumePreferenceSave(submitted, submitted, serverCanonical);
    assert.equal(clean.hasNewerUnsavedEdits, false);
    assert.equal(areResumePreferencesEqual(clean.nextDraft, clean.nextBaseline), true);

    // Case 2: User changed spacing & page_size while PATCH was in flight -> newer edits preserved!
    const preserved = reconcileResumePreferenceSave(submitted, newerUserDraft, serverCanonical);
    assert.equal(preserved.hasNewerUnsavedEdits, true);
    assert.equal(preserved.nextDraft.spacing, 'compact');
    assert.equal(preserved.nextDraft.page_size, 'Letter');
    assert.equal(preserved.nextBaseline.spacing, 'standard');
    assert.equal(areResumePreferencesEqual(preserved.nextDraft, preserved.nextBaseline), false);
  });

  it('preserves exact Step 5E contracts, validates expected_updated_at, and localizes conflict errors', async () => {
    const {
      serializeResumePreferencesForOwner,
      validateResumePreferencesPatchBodyKeys,
    } = await import('../server/privacySerializers.ts');
    const { localizeErrorMessage } = await import('./i18n.ts');

    // Exact 6 colour themes & field names preserved
    assert.deepEqual(RESUME_COLOR_THEMES, [
      'navy_teal',
      'classic_slate',
      'forest_emerald',
      'burgundy_ink',
      'charcoal_mono',
      'royal_blue',
    ]);
    const defaults = createCanonicalDefaultPreferences('classic', 'en');
    assert.equal(defaults.color_theme, 'classic_slate');
    assert.equal('section_visibility' in defaults, true);
    assert.equal('reference_display_mode' in defaults, true);

    // QA-5H-005: validateResumePreferencesPatchBodyKeys requires explicit expected_updated_at (null or valid ISO)
    const missingExpected = validateResumePreferencesPatchBodyKeys({ preferences: defaults });
    assert.equal(missingExpected.valid, false);
    assert.equal(missingExpected.field, 'expected_updated_at');
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        expected_updated_at: null,
      }).valid,
      true
    );
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        expected_updated_at: '2026-12-25T10:15:30.123Z',
      }).valid,
      true
    );
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        expected_updated_at: '2026-12-25T10:15:30+00:00',
      }).valid,
      true
    );
    // Rejects malformed expected_updated_at and forbidden sibling/ownership fields
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        expected_updated_at: 'not-a-timestamp',
      }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        expected_updated_at: 123456789,
      }).valid,
      false
    );
    assert.equal(
      validateResumePreferencesPatchBodyKeys({
        preferences: defaults,
        updated_at: '2026-12-25T10:15:30.123Z',
      }).valid,
      false
    );

    // Serializer exposes existing row updated_at even when resume_preferences is {} (e.g. references saved first)
    const serializedFromRefsRow = serializeResumePreferencesForOwner(
      {
        resume_preferences: {},
        updated_at: '2026-12-25T11:00:00.000Z',
      },
      'bm'
    );
    assert.equal(serializedFromRefsRow.status, 'default');
    assert.equal(serializedFromRefsRow.updated_at, '2026-12-25T11:00:00.000Z');
    assert.deepEqual(
      Object.keys(serializedFromRefsRow).sort(),
      ['preferences', 'status', 'stored_schema_version', 'updated_at']
    );

    const serializedNoRow = serializeResumePreferencesForOwner(null, 'en');
    assert.equal(serializedNoRow.status, 'default');
    assert.equal(serializedNoRow.updated_at, null);

    // BM localization for concurrency & future-version errors
    const bmConflict = localizeErrorMessage(
      'Your saved resume preferences were updated elsewhere since you loaded them. Reload the latest saved preferences before saving again.',
      'bm'
    );
    assert.equal(bmConflict.includes('dikemas kini di tempat lain'), true);
    const bmFuture = localizeErrorMessage(
      'Your saved resume preferences were created by a newer version of SaHARA and cannot be overwritten from this version.',
      'bm'
    );
    assert.equal(bmFuture.includes('versi SaHARA yang lebih baharu'), true);
  });
});


