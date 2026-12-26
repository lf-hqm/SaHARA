import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RESUME_SECTION_IDS,
  RESUME_TEMPLATE_IDS,
  type ExtendedGraduateProfileFields,
} from './profileContracts.ts';
import type { GraduateProfile } from './types.ts';
import { normalizeProfileForResume } from './profileFoundation.ts';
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
  RESUME_TEMPLATE_METADATA,
  sanitizeResumeExternalUrl,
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

