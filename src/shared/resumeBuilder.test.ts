import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RESUME_SECTION_IDS,
  RESUME_TEMPLATE_IDS,
  type ExtendedGraduateProfileFields,
} from './profileContracts.ts';
import type { GraduateProfile } from './types.ts';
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
