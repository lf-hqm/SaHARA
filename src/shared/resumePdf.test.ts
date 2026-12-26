import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import {
  RESUME_TEMPLATE_IDS,
  type ExtendedGraduateProfileFields,
  type ProfessionalReferenceEntry,
  type ResumePreferences,
} from './profileContracts.ts';
import type { GraduateProfile } from './types.ts';
import { createCanonicalDefaultPreferences } from './resumeTemplateDefaults.ts';
import {
  buildSafeResumeDocumentData,
  projectVerifiedPrintableReferences,
} from './resumeBuilder.ts';
import {
  analyzeResumeUnicodeNeeds,
  buildPdfProfileFingerprint,
  buildPdfReferenceFingerprint,
  buildPdfSettingsFingerprint,
  buildSafeResumePdfFilename,
  buildSafeResumePdfMetadata,
  evaluateResumeExportEligibility,
  getResumePdfFontSpec,
  getResumePdfPageDimensions,
  isPdfExportSnapshotCurrent,
  prepareResumePdfDocumentModel,
  RESUME_PDF_PAGE_DIMENSIONS,
  resumePdfHyphenationCallback,
  type ResumePdfDocumentModel,
} from './resumePdfModel.ts';
import { ensureResumePdfFontsRegistered } from '../components/resume/pdf/pdfFonts.ts';
import { ResumePdfDocument } from '../components/resume/pdf/ResumePdfDocument.tsx';

// ---------------------------------------------------------------------------
// Fictional Test Fixtures (100% synthetic — zero real people or real records)
// ---------------------------------------------------------------------------

const CONSENT_TIMESTAMP_SENTINEL = '2026-04-19T07:13:59.000Z';

const PRIVACY_SENTINELS = [
  'INTERNAL_GRAD_ID_SENTINEL_777',
  'INTERNAL_USER_ID_SENTINEL_888',
  'SENTINEL_PHOTO_PATH_SECRET.jpg',
  'PREFERRED_LOC_TAWAU_SENTINEL',
  '98765',
  CONSENT_TIMESTAMP_SENTINEL,
  'UNATTESTED_REF_EMAIL_SENTINEL@example.test',
  'UNATTESTED_REF_PHONE_SENTINEL',
  'INTERNAL_REF_ID_SENTINEL_001',
  'javascript:alert(1)',
  'https://localhost/internal-secret',
  'https://demo_user:demo_secret@example.com/private',
];

const FICTIONAL_CORE_PROFILE: Partial<GraduateProfile> & Record<string, unknown> = {
  id: 'INTERNAL_GRAD_ID_SENTINEL_777',
  user_id: 'INTERNAL_USER_ID_SENTINEL_888',
  profile_photo_path: 'SENTINEL_PHOTO_PATH_SECRET.jpg',
  full_name: 'Nur Aisyah Élodie Binti Rahman',
  email: 'aisyah.fictional@example.test',
  phone: '+60 13-555 0192',
  institution: 'Universiti Malaysia Sabah (UMS) / 沙巴大学',
  faculty: 'Faculty of Computing & Informatics',
  qualification_level: 'Bachelor Degree',
  programme: 'Software Engineering',
  graduation_year: 2027,
  transcript_status: 'Temporary / Provisional Transcript',
  technical_skills: ['C++', 'C#', '.NET', 'Node.js', 'MATLAB', 'AutoCAD'],
  practical_skills: ['PLC Ladder Diagnostics', 'Automated QA Testing'],
  soft_skills: ['Technical Documentation', 'Cross-Team Communication'],
  fyp_title: 'Solar Fault Alert Platform',
  fyp_summary: 'Real-time photovoltaic inverter telemetry monitor.',
  fyp_not_applicable: false,
  internship_org: 'Borneo Grid Labs Sdn Bhd',
  internship_role: 'Junior Systems Intern',
  internship_summary: 'Supported firmware testing and dashboard verification.',
  internship_not_applicable: false,
  certifications: ['AWS Cloud Practitioner Essentials'],
  employment_status: 'Looking for STEM/TVET Job',
  preferred_field: 'Software Engineering',
  preferred_location: 'PREFERRED_LOC_TAWAU_SENTINEL',
  availability: 'Immediate',
  experience_years: 'Less than 1 year (Internship)',
  expected_salary_rm: 98765,
  languages: ['Bahasa Melayu', 'English', 'Kadazandusun', 'Mandarin'],
  portfolio_url: 'https://aisyah-fictional.example.com/portfolio',
  career_summary:
    'Final-year Software Engineering candidate building dependable embedded diagnostics and web applications for Sabah energy systems.',
  account_consent: true,
  employer_preview_consent: true,
  completion_score: 95,
  updated_at: '2026-12-10T10:00:00.000Z',
};

const FICTIONAL_EXTENDED_PROFILE: ExtendedGraduateProfileFields = {
  headline: 'Software & Embedded Systems Candidate — C++ / .NET / Node.js',
  academic_stage: 'final_year_student',
  opportunity_preference: 'internship',
  expected_graduation_month: '2027-07',
  cgpa: 3.84,
  cgpa_scale: 4.0,
  current_location: 'Kota Kinabalu, Sabah',
  linkedin_url: 'https://www.linkedin.com/in/aisyah-fictional',
  github_url: 'https://github.com/aisyah-fictional',
  other_links: [
    { id: 'lnk-1', label: 'Research Notes', url: 'https://notes.example.com/aisyah' },
    { id: 'lnk-bad-1', label: 'Bad Script Link', url: 'javascript:alert(1)' },
    { id: 'lnk-bad-2', label: 'Local Link', url: 'https://localhost/internal-secret' },
    {
      id: 'lnk-bad-3',
      label: 'Cred Leak Link',
      url: 'https://demo_user:demo_secret@example.com/private',
    },
  ],
  additional_education: [
    {
      id: 'edu-add-1',
      institution: 'Kolej Matrikulasi Labuan',
      qualification: 'Matriculation Certificate',
      programme: 'Physical Science Module',
      start_month: '2022-07',
      end_month: '2023-05',
      is_current: false,
      cgpa: 3.92,
      cgpa_scale: 4.0,
      relevant_coursework: ['Embedded C++ Systems', 'Applied Physics', 'MATLAB Modelling'],
      academic_honours: 'Dean’s List Award',
    },
  ],
  work_experiences: [
    {
      id: 'exp-1',
      organisation: 'Borneo Grid Labs Sdn Bhd',
      position: 'Software Engineering Intern',
      experience_type: 'internship',
      location: 'Kota Kinabalu, Sabah',
      start_month: '2026-02',
      end_month: '2026-07',
      is_current: false,
      description:
        'Developed Node.js and .NET telemetry ingestion pipelines for rural microgrid sensors.',
      highlights: [
        'Reduced telemetry alert latency by 34% using structured C# workers.',
        'Automated CAD verification scripts interfacing with AutoCAD exports.',
      ],
    },
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'Smart Solar Inverter Fault Alert Platform',
      category: 'fyp',
      role: 'Lead Developer',
      start_month: '2026-03',
      end_month: null,
      is_ongoing: true,
      description:
        'End-to-end fault detection dashboard combining MATLAB simulation and Node.js APIs.',
      highlights: ['Processed 12,000+ simulated fault readings with C++ edge filters.'],
      technologies: ['C++', 'Node.js', 'MATLAB'],
      url: 'https://github.com/aisyah-fictional/solar-fault-alert',
    },
  ],
  activities_awards: [
    {
      id: 'act-1',
      title: 'Sabah Campus Engineering Hackathon',
      organisation: 'UMS Computing Society',
      role: 'Team Lead',
      category: 'competition',
      start_month: '2025-11',
      end_month: '2025-11',
      is_ongoing: false,
      description: 'Led a four-student team building an offline flood sensor prototype.',
      achievement: '1st Place — Best Technical Implementation',
    },
  ],
  detailed_certifications: [
    {
      id: 'cert-1',
      name: 'AWS Cloud Practitioner Essentials',
      issuer: 'Amazon Web Services Training',
      issue_month: '2026-01',
      expiry_month: null,
      credential_id: 'AWS-FICTIONAL-01',
      credential_url: 'https://verify.example.com/cert/aws-fictional-01',
    },
  ],
};

const FICTIONAL_REFERENCES: ProfessionalReferenceEntry[] = [
  {
    id: 'INTERNAL_REF_ID_SENTINEL_001',
    name: 'Dr. Faridah Binti Kassim',
    position: 'Senior Lecturer',
    organisation: 'Universiti Malaysia Sabah',
    relationship: 'Final-Year Project Supervisor',
    email: 'faridah.fictional@example.test',
    phone: '+60 88-555 0144',
    consent_attested: true,
    consent_attested_at: CONSENT_TIMESTAMP_SENTINEL,
  },
  {
    id: 'ref-unattested',
    name: 'Unattested Referee Should Be Excluded',
    position: 'Manager',
    organisation: 'Hidden Org',
    relationship: 'Supervisor',
    email: 'UNATTESTED_REF_EMAIL_SENTINEL@example.test',
    phone: 'UNATTESTED_REF_PHONE_SENTINEL',
    consent_attested: false,
    consent_attested_at: null,
  },
];

// ---------------------------------------------------------------------------
// PDF Binary & Ghostscript Text Inspection Helpers
// ---------------------------------------------------------------------------

function extractPdfMediaBoxes(pdfBuffer: Buffer): Array<{ width: number; height: number }> {
  const latin1 = pdfBuffer.toString('latin1');
  const matches = [...latin1.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/g)];
  return matches.map((m) => ({
    width: Number(m[1]),
    height: Number(m[2]),
  }));
}

function extractTextWithGhostscript(pdfBuffer: Buffer): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sahara-pdf-test-'));
  const pdfPath = path.join(tmpDir, 'sample.pdf');
  try {
    fs.writeFileSync(pdfPath, pdfBuffer);
    const out = execFileSync(
      'gs',
      ['-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=txtwrite', '-sOutputFile=-', pdfPath],
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
    );
    return out;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function renderModelToBuffer(model: ResumePdfDocumentModel): Promise<Buffer> {
  ensureResumePdfFontsRegistered(model.unicode.needsUnicodeFallback);
  const el = React.createElement(ResumePdfDocument, { model }) as unknown as React.ReactElement;
  const buf = await renderToBuffer(el as any);
  return Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
}

// ===========================================================================
// A. Shared PDF Preparation & Export Eligibility
// ===========================================================================

describe('Step 5G — A. Shared PDF Preparation & Export Eligibility', () => {
  it('prepares valid PDF models for all 8 templates with exact A4/Letter dimensions and non-destructive inputs', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const snapshotBefore = JSON.stringify(docData);

    for (const templateId of RESUME_TEMPLATE_IDS) {
      const prefs = createCanonicalDefaultPreferences(templateId, 'en');
      const prefsBefore = JSON.stringify(prefs);

      const modelA4 = prepareResumePdfDocumentModel({
        data: docData,
        preferences: { ...prefs, page_size: 'A4' },
        referenceDisplayState: 'upon_request',
        printableReferences: [],
      });
      assert.equal(modelA4.templateId, templateId);
      assert.equal(modelA4.pageDimensions.widthPt, 595.28);
      assert.equal(modelA4.pageDimensions.heightPt, 841.89);

      const modelLetter = prepareResumePdfDocumentModel({
        data: docData,
        preferences: { ...prefs, page_size: 'Letter' },
        referenceDisplayState: 'upon_request',
        printableReferences: [],
      });
      assert.equal(modelLetter.pageDimensions.widthPt, 612);
      assert.equal(modelLetter.pageDimensions.heightPt, 792);

      // Inputs were never mutated
      assert.equal(JSON.stringify(prefs), prefsBefore);
    }

    assert.equal(JSON.stringify(docData), snapshotBefore);
    assert.deepEqual(getResumePdfPageDimensions('A4'), RESUME_PDF_PAGE_DIMENSIONS.A4);
    assert.deepEqual(getResumePdfPageDimensions('Letter'), RESUME_PDF_PAGE_DIMENSIONS.Letter);
    assert.equal(getResumePdfFontSpec('inter_clean').bodyFamily, 'NotoSans');
    assert.equal(getResumePdfFontSpec('source_serif').bodyFamily, 'NotoSerif');
    assert.equal(getResumePdfFontSpec('georgia_classic').bodyFamily, 'LiberationSerif');
    assert.equal(getResumePdfFontSpec('system_sans').bodyFamily, 'LiberationSans');
  });

  it('enforces complete-document export eligibility for every blocked and allowed state', () => {
    const base = {
      extStatus: 'ready' as const,
      prefLoadState: 'saved' as const,
      isRefLoading: false,
      isRefError: false,
      hasAnyProfileContent: true,
      hasValidSession: true,
    };

    assert.equal(evaluateResumeExportEligibility(base).canDownloadPdf, true);
    assert.equal(evaluateResumeExportEligibility(base).canPrint, true);
    assert.equal(evaluateResumeExportEligibility(base).pdfBlockReason, null);

    // Every blocking state prevents direct PDF download with explicit reason
    assert.equal(
      evaluateResumeExportEligibility({ ...base, hasValidSession: false }).pdfBlockReason,
      'session_invalid'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, extStatus: 'loading' }).pdfBlockReason,
      'extended_loading'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, extStatus: 'error' }).pdfBlockReason,
      'extended_error'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, prefLoadState: 'loading' }).pdfBlockReason,
      'preferences_loading'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, prefLoadState: 'error' }).pdfBlockReason,
      'preferences_error'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, isRefLoading: true }).pdfBlockReason,
      'references_loading'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, isRefError: true }).pdfBlockReason,
      'references_error'
    );
    assert.equal(
      evaluateResumeExportEligibility({ ...base, hasAnyProfileContent: false }).pdfBlockReason,
      'empty_profile'
    );

    // Partial preview (extStatus === 'error') blocks both Print and Download PDF
    const errRes = evaluateResumeExportEligibility({ ...base, extStatus: 'error' });
    assert.equal(errRes.canDownloadPdf, false);
    assert.equal(errRes.canPrint, false);
  });
});

// ===========================================================================
// B. Filename Sanitisation & Hyphenation
// ===========================================================================

describe('Step 5G — B. Filename Sanitisation & Technical Wrapping', () => {
  it('generates clean, cross-platform safe bilingual PDF filenames across edge cases', () => {
    assert.equal(buildSafeResumePdfFilename('Nur Aisyah', 'en'), 'Nur_Aisyah_Resume.pdf');
    assert.equal(buildSafeResumePdfFilename('Nur Aisyah', 'bm'), 'Nur_Aisyah_Resume_BM.pdf');
    assert.equal(buildSafeResumePdfFilename('Élodie 陈明华', 'en'), 'Élodie_陈明华_Resume.pdf');
    assert.equal(buildSafeResumePdfFilename('', 'en'), 'SaHARA_Resume.pdf');
    assert.equal(buildSafeResumePdfFilename('   ', 'bm'), 'SaHARA_Resume_BM.pdf');
    assert.equal(buildSafeResumePdfFilename(null, 'en'), 'SaHARA_Resume.pdf');

    // Path traversal, separators, control & bidi override characters stripped
    const traversal = buildSafeResumePdfFilename('../../etc/passwd\u0000\u202E', 'en');
    assert.equal(traversal.includes('..'), false);
    assert.equal(traversal.includes('/'), false);
    assert.equal(traversal.includes('\\'), false);
    assert.equal(traversal.endsWith('_Resume.pdf'), true);

    // Repeated .pdf suffixes stripped cleanly
    assert.equal(buildSafeResumePdfFilename('Aisyah.pdf.PDF', 'en'), 'Aisyah_Resume.pdf');
    assert.equal(buildSafeResumePdfFilename('Aisyah_Resume', 'en'), 'Aisyah_Resume.pdf');

    // Reserved Windows basenames fall back cleanly
    assert.equal(buildSafeResumePdfFilename('CON', 'en'), 'SaHARA_Resume.pdf');
    assert.equal(buildSafeResumePdfFilename('nul', 'bm'), 'SaHARA_Resume_BM.pdf');
    assert.equal(buildSafeResumePdfFilename('LPT1', 'en'), 'SaHARA_Resume.pdf');

    // Very long names bounded safely
    const longName = buildSafeResumePdfFilename('A'.repeat(180), 'en');
    assert.ok(longName.length <= 72, `Filename too long: ${longName.length}`);
    assert.ok(longName.endsWith('_Resume.pdf'));
  });

  it('preserves technical keywords intact and wraps CJK and very long URLs cleanly', () => {
    for (const token of ['C++', 'C#', '.NET', 'Node.js', 'MATLAB', 'AutoCAD']) {
      assert.deepEqual(resumePdfHyphenationCallback(token), [token]);
    }
    const cjkWrapped = resumePdfHyphenationCallback('沙巴大学');
    assert.deepEqual(cjkWrapped, ['沙', '巴', '大', '学']);

    const longUrl = 'https://example.com/very/long/portfolio/project/path/for/resume-testing';
    const urlParts = resumePdfHyphenationCallback(longUrl);
    assert.ok(urlParts.length > 2);
    assert.equal(urlParts.join(''), longUrl);
  });
});

// ===========================================================================
// C. Privacy, Metadata & Unicode Coverage Safeguards
// ===========================================================================

describe('Step 5G — C. Privacy, Metadata & Unicode Safeguards', () => {
  it('excludes all private sentinels, unsafe URLs, and internal IDs from model and metadata', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const prefs = createCanonicalDefaultPreferences('modern', 'en');
    const model = prepareResumePdfDocumentModel({
      data: docData,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
      printableReferences: [],
    });

    const serialized = JSON.stringify(model);
    for (const sentinel of PRIVACY_SENTINELS) {
      assert.equal(
        serialized.includes(sentinel),
        false,
        `Privacy sentinel leaked into PDF model: ${sentinel}`
      );
    }

    // Minimal metadata only
    const meta = buildSafeResumePdfMetadata('Nur Aisyah', 'en');
    assert.equal(meta.title, 'Nur Aisyah — Résumé');
    assert.equal(meta.author, 'Nur Aisyah');
    assert.equal(meta.creator, 'SaHARA');
    assert.equal(meta.producer, 'SaHARA');
    assert.equal(JSON.stringify(meta).includes('INTERNAL'), false);

    // Safe links preserved, unsafe links stripped
    const urls = model.data.links.map((l) => l.url);
    assert.ok(urls.includes('https://aisyah-fictional.example.com/portfolio'));
    assert.ok(urls.includes('https://notes.example.com/aisyah'));
    assert.equal(urls.some((u) => u.includes('localhost') || u.includes('javascript:')), false);
  });

  it('detects BMP CJK fallback need and flags non-BMP unsupported characters instead of emitting tofu', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const analysis = analyzeResumeUnicodeNeeds(docData, []);
    assert.equal(analysis.needsUnicodeFallback, true);
    assert.deepEqual(analysis.unsupportedCharacters, []);

    const withEmoji = { ...docData, headline: 'Software Engineer 🚀' };
    const emojiAnalysis = analyzeResumeUnicodeNeeds(withEmoji, []);
    assert.ok(emojiAnalysis.unsupportedCharacters.includes('🚀'));
  });
});

// ===========================================================================
// D. ATS-Friendly Restrictions at the PDF Boundary
// ===========================================================================

describe('Step 5G — D. ATS-Friendly Restrictions', () => {
  it('forcibly clamps incompatible preferences on ats_friendly at the PDF boundary', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const malformedAtsPrefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('ats_friendly', 'en'),
      layout: 'two_column',
      color_theme: 'royal_blue',
      show_sahara_branding: true,
      show_photo: true as unknown as false,
    };

    const model = prepareResumePdfDocumentModel({
      data: docData,
      preferences: malformedAtsPrefs,
      referenceDisplayState: 'upon_request',
    });

    assert.equal(model.templateId, 'ats_friendly');
    assert.equal(model.effectivePrefs.layout, 'single_column');
    assert.equal(model.effectivePrefs.color_theme, 'charcoal_mono');
    assert.equal(model.effectivePrefs.show_sahara_branding, false);
    assert.equal(model.effectivePrefs.show_photo, false);
    assert.equal(model.showBranding, false);
    assert.equal(model.layoutPlan.isTwoColumn, false);
  });
});

// ===========================================================================
// E. Reference Lifecycle & Privacy Enforcement
// ===========================================================================

describe('Step 5G — E. Reference Privacy Enforcement', () => {
  it('enforces upon_request, hidden, unconfirmed show_details, and confirmed eligible references', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const { printable, excludedCount } = projectVerifiedPrintableReferences(FICTIONAL_REFERENCES);
    assert.equal(printable.length, 1);
    assert.equal(excludedCount, 1);

    // 1. upon_request never includes referee contacts even if passed
    const uponReqModel = prepareResumePdfDocumentModel({
      data: docData,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'en'),
        reference_display_mode: 'upon_request',
      },
      referenceDisplayState: 'upon_request',
      printableReferences: printable,
    });
    assert.equal(uponReqModel.referenceDisplayState, 'upon_request');
    assert.equal(uponReqModel.printableReferences.length, 0);

    // 2. hidden removes references section completely
    const hiddenModel = prepareResumePdfDocumentModel({
      data: docData,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'en'),
        reference_display_mode: 'hidden',
      },
      referenceDisplayState: 'hidden',
      printableReferences: printable,
    });
    assert.equal(hiddenModel.referenceDisplayState, 'hidden');
    assert.equal(hiddenModel.visibleSections.includes('references'), false);

    // 3. Unconfirmed show_details falls back to upon_request and omits contacts
    const unconfirmedModel = prepareResumePdfDocumentModel({
      data: docData,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'en'),
        reference_display_mode: 'show_details',
      },
      referenceDisplayState: 'upon_request',
      printableReferences: printable,
    });
    assert.equal(unconfirmedModel.referenceDisplayState, 'upon_request');
    assert.equal(unconfirmedModel.printableReferences.length, 0);

    // 4. Confirmed show_details includes only allowlisted fields (no id/consent metadata)
    const confirmedModel = prepareResumePdfDocumentModel({
      data: docData,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'en'),
        reference_display_mode: 'show_details',
      },
      referenceDisplayState: 'details',
      printableReferences: printable,
    });
    assert.equal(confirmedModel.referenceDisplayState, 'details');
    assert.equal(confirmedModel.printableReferences.length, 1);
    assert.equal(confirmedModel.printableReferences[0].name, 'Dr. Faridah Binti Kassim');
    assert.deepEqual(
      Object.keys(confirmedModel.printableReferences[0]).sort(),
      ['email', 'name', 'organisation', 'phone', 'position', 'relationship']
    );
  });
});

// ===========================================================================
// F. Async Snapshot Invalidation Policy
// ===========================================================================

describe('Step 5G — F. Async Snapshot Invalidation', () => {
  it('invalidates in-flight export on session switch, demo reset, settings change, or reference withdrawal', () => {
    const docData = buildSafeResumeDocumentData(
      FICTIONAL_CORE_PROFILE,
      FICTIONAL_EXTENDED_PROFILE,
      'en'
    );
    const prefs = createCanonicalDefaultPreferences('modern', 'en');
    const settingsFp = buildPdfSettingsFingerprint(prefs);
    const refFp = buildPdfReferenceFingerprint('details', true, 1);
    const profileFp = buildPdfProfileFingerprint(docData);

    const snapshot = {
      sessionKey: 'grad-1::demo-1',
      requestId: 3,
      settingsFingerprint: settingsFp,
      referenceFingerprint: refFp,
      profileFingerprint: profileFp,
    };

    const live = {
      sessionKey: 'grad-1::demo-1',
      latestRequestId: 3,
      settingsFingerprint: settingsFp,
      referenceFingerprint: refFp,
      profileFingerprint: profileFp,
    };

    assert.equal(isPdfExportSnapshotCurrent(snapshot, live), true);
    assert.equal(isPdfExportSnapshotCurrent(snapshot, { ...live, latestRequestId: 4 }), false);
    assert.equal(
      isPdfExportSnapshotCurrent(snapshot, { ...live, sessionKey: 'grad-2::demo-1' }),
      false
    );
    assert.equal(
      isPdfExportSnapshotCurrent(snapshot, { ...live, sessionKey: 'grad-1::demo-2' }),
      false
    );
    assert.equal(
      isPdfExportSnapshotCurrent(snapshot, {
        ...live,
        settingsFingerprint: buildPdfSettingsFingerprint({ ...prefs, page_size: 'Letter' }),
      }),
      false
    );
    assert.equal(
      isPdfExportSnapshotCurrent(snapshot, {
        ...live,
        referenceFingerprint: buildPdfReferenceFingerprint('upon_request', false, 0),
      }),
      false
    );
  });
});

// ===========================================================================
// G–H. Actual Real PDF Binary Generation & Inspection (Section 33 — 13 Scenarios)
// ===========================================================================

describe('Step 5G — G–H. Real PDF Binary Generation across all 8 templates & 13 scenarios', () => {
  const fullDataEn = buildSafeResumeDocumentData(
    FICTIONAL_CORE_PROFILE,
    FICTIONAL_EXTENDED_PROFILE,
    'en'
  );
  const fullDataBm = buildSafeResumeDocumentData(
    FICTIONAL_CORE_PROFILE,
    FICTIONAL_EXTENDED_PROFILE,
    'bm'
  );
  const verifiedRefs = projectVerifiedPrintableReferences(FICTIONAL_REFERENCES).printable;

  it('Scenario 1: ATS-Friendly (A4, EN) — valid PDF, exact A4 dimensions, selectable text, no branding or sentinels', async () => {
    const prefs = {
      ...createCanonicalDefaultPreferences('ats_friendly', 'en'),
      show_sahara_branding: true, // must be forcibly ignored on ATS
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);

    assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
    assert.ok(pdfBuf.length > 5000);
    const boxes = extractPdfMediaBoxes(pdfBuf);
    assert.ok(boxes.length >= 1);
    assert.ok(Math.abs(boxes[0].width - 595.28) < 0.5);
    assert.ok(Math.abs(boxes[0].height - 841.89) < 0.5);

    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.includes('Nur Aisyah'));
    assert.ok(text.includes('C++') && text.includes('C#') && text.includes('.NET'));
    assert.ok(text.includes('Node.js') && text.includes('MATLAB') && text.includes('AutoCAD'));
    assert.ok(text.includes('沙巴大学'));
    assert.equal(text.includes('Created with SaHARA'), false);
    for (const sentinel of PRIVACY_SENTINELS) {
      assert.equal(text.includes(sentinel), false, `Sentinel found in PDF text: ${sentinel}`);
    }
  });

  it('Scenario 2: Classic (Letter, customised font) — exact Letter dimensions & serif rendering', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('classic', 'en'),
      page_size: 'Letter',
      font_preset: 'georgia_classic',
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const boxes = extractPdfMediaBoxes(pdfBuf);
    assert.ok(boxes.length >= 1);
    assert.ok(Math.abs(boxes[0].width - 612) < 0.5);
    assert.ok(Math.abs(boxes[0].height - 792) < 0.5);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.toUpperCase().includes('EDUCATION'));
    assert.ok(text.includes('Borneo Grid Labs Sdn Bhd'));
  });

  it('Scenario 3: Modern (A4, two columns) — clean two-column text extraction', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('modern', 'en'),
      layout: 'two_column',
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
    const text = extractTextWithGhostscript(pdfBuf);
    const upper = text.toUpperCase();
    assert.ok(upper.includes('SKILLS') && upper.includes('LANGUAGES') && upper.includes('PROJECTS'));
  });

  it('Scenario 4: Professional (A4, Bahasa Melayu) — independent BM document headings & labels', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('professional', 'bm'),
      language: 'bm',
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataBm,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const text = extractTextWithGhostscript(pdfBuf);
    const upper = text.toUpperCase();
    assert.ok(upper.includes('RINGKASAN PROFESIONAL'));
    assert.ok(upper.includes('PENGALAMAN KERJA'));
    assert.ok(upper.includes('PENDIDIKAN'));
    assert.ok(text.includes('Rujukan profesional tersedia atas permintaan.'));
  });

  it('Scenario 5: Executive (Letter, compact spacing) — Letter dimensions & Executive headings', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('executive', 'en'),
      page_size: 'Letter',
      spacing: 'compact',
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const boxes = extractPdfMediaBoxes(pdfBuf);
    assert.ok(Math.abs(boxes[0].width - 612) < 0.5);
    assert.ok(Math.abs(boxes[0].height - 792) < 0.5);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.toUpperCase().includes('EXECUTIVE SUMMARY'));
  });

  it('Scenario 6: Creative (A4, two columns, burgundy_ink theme)', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('creative', 'en'),
      layout: 'two_column',
      color_theme: 'burgundy_ink',
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
    const text = extractTextWithGhostscript(pdfBuf);
    const upper = text.toUpperCase();
    assert.ok(upper.includes('SELECTED PROJECTS'));
    assert.ok(upper.includes('PORTFOLIO & LINKS'));
  });

  it('Scenario 7: Fresh Graduate (A4, expected graduation & coursework)', async () => {
    const prefs = createCanonicalDefaultPreferences('fresh_graduate', 'en');
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.includes('Expected Graduation: Jul 2027'));
    assert.ok(text.includes('Embedded C++ Systems'));
    assert.ok(text.toUpperCase().includes('ACADEMIC & PRACTICAL PROJECTS'));
  });

  it('Scenario 8: STEM / Technical (A4, technical keywords + Unicode/CJK)', async () => {
    const prefs = createCanonicalDefaultPreferences('stem_technical', 'en');
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'upon_request',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.toUpperCase().includes('TECHNICAL & PRACTICAL SKILLS'));
    assert.ok(text.includes('C++') && text.includes('.NET') && text.includes('AutoCAD'));
    assert.ok(text.includes('沙巴大学'));
    assert.ok(text.includes('Élodie'));
  });

  it('Scenario 9: Hidden sections & customised section order respected in actual PDF text', async () => {
    const prefs: ResumePreferences = {
      ...createCanonicalDefaultPreferences('professional', 'en'),
      section_visibility: {
        summary: true,
        education: true,
        experience: true,
        projects: false,
        skills: true,
        certifications: false,
        activities_awards: false,
        languages: true,
        references: false,
      },
      section_order: [
        'skills',
        'education',
        'experience',
        'summary',
        'projects',
        'certifications',
        'activities_awards',
        'languages',
        'references',
      ],
    };
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: prefs,
      referenceDisplayState: 'hidden',
    });
    const pdfBuf = await renderModelToBuffer(model);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.equal(text.includes('Smart Solar Inverter Fault Alert Platform'), false);
    assert.equal(text.includes('AWS Cloud Practitioner Essentials'), false);
    assert.equal(text.includes('Sabah Campus Engineering Hackathon'), false);
    assert.equal(text.includes('References available upon request.'), false);
    const upper = text.toUpperCase();
    assert.ok(upper.indexOf('SKILLS') !== -1 && upper.indexOf('EDUCATION') !== -1);
    assert.ok(upper.indexOf('SKILLS') < upper.indexOf('EDUCATION'));
  });

  it('Scenario 10: Optional branding enabled on non-ATS template (EN & BM)', async () => {
    const enModel = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'en'),
        show_sahara_branding: true,
      },
      referenceDisplayState: 'upon_request',
    });
    const enText = extractTextWithGhostscript(await renderModelToBuffer(enModel));
    assert.ok(enText.includes('Created with SaHARA'));

    const bmModel = prepareResumePdfDocumentModel({
      data: fullDataBm,
      preferences: {
        ...createCanonicalDefaultPreferences('classic', 'bm'),
        language: 'bm',
        show_sahara_branding: true,
      },
      referenceDisplayState: 'upon_request',
    });
    const bmText = extractTextWithGhostscript(await renderModelToBuffer(bmModel));
    assert.ok(bmText.includes('Dihasilkan dengan SaHARA'));
  });

  it('Scenario 11: Explicitly confirmed fictional references included without consent metadata', async () => {
    const model = prepareResumePdfDocumentModel({
      data: fullDataEn,
      preferences: {
        ...createCanonicalDefaultPreferences('professional', 'en'),
        reference_display_mode: 'show_details',
      },
      referenceDisplayState: 'details',
      printableReferences: verifiedRefs,
    });
    const pdfBuf = await renderModelToBuffer(model);
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.includes('Dr. Faridah Binti Kassim'));
    assert.ok(text.includes('faridah.fictional@example.test'));
    assert.ok(text.includes('+60 88-555 0144'));
    assert.equal(text.includes(CONSENT_TIMESTAMP_SENTINEL), false);
    assert.equal(text.includes('UNATTESTED_REF_EMAIL_SENTINEL'), false);
  });

  it('Scenario 12: Long multi-page document spans >= 2 pages preserving first and last entries', async () => {
    const manyExps = Array.from({ length: 8 }, (_, idx) => ({
      id: `exp-long-${idx}`,
      organisation: `Sabah Engineering Systems Unit ${idx + 1}`,
      position: `Systems Engineer Role ${idx + 1}`,
      experience_type: 'full_time' as const,
      location: 'Kota Kinabalu, Sabah',
      start_month: `202${Math.min(5, Math.floor(idx / 2))}-01`,
      end_month: `202${Math.min(5, Math.floor(idx / 2))}-12`,
      is_current: false,
      description: `Delivered scalable infrastructure telemetry modules and quality automation suite for regional facility ${idx + 1}.`,
      highlights: [
        `FIRST_BULLET_MARKER_${idx + 1}: Architected deterministic data checks across distributed sensors.`,
        `SECOND_BULLET_MARKER_${idx + 1}: Documented standard operating procedures for engineering teams.`,
      ],
    }));

    const longExt: ExtendedGraduateProfileFields = {
      ...FICTIONAL_EXTENDED_PROFILE,
      work_experiences: manyExps,
    };
    const longData = buildSafeResumeDocumentData(FICTIONAL_CORE_PROFILE, longExt, 'en');
    const model = prepareResumePdfDocumentModel({
      data: longData,
      preferences: {
        ...createCanonicalDefaultPreferences('professional', 'en'),
        spacing: 'relaxed',
      },
      referenceDisplayState: 'upon_request',
    });

    const pdfBuf = await renderModelToBuffer(model);
    const boxes = extractPdfMediaBoxes(pdfBuf);
    assert.ok(boxes.length >= 2, `Expected multi-page PDF (>= 2 pages), got ${boxes.length}`);

    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.includes('Sabah Engineering Systems Unit 1'));
    assert.ok(text.includes('Sabah Engineering Systems Unit 8'));
    assert.ok(text.includes('FIRST_BULLET_MARKER_1'));
    assert.ok(text.includes('SECOND_BULLET_MARKER_8'));
  });

  it('Scenario 13: Sparse legacy-only profile + valid zero CGPA (0.00) renders cleanly', async () => {
    const sparseProfile: Partial<GraduateProfile> = {
      id: 'sparse-1',
      full_name: 'Hafiz Bin Ismail',
      email: 'hafiz.fictional@example.test',
      institution: 'Politeknik Kota Kinabalu',
      qualification_level: 'TVET Diploma',
      programme: 'Electrical Engineering',
      graduation_year: 2025,
      technical_skills: ['AutoCAD'],
    };
    const zeroCgpaExt: ExtendedGraduateProfileFields = {
      headline: '',
      academic_stage: 'fresh_graduate',
      expected_graduation_month: null,
      cgpa: 0,
      cgpa_scale: 4.0,
      current_location: '',
      linkedin_url: '',
      github_url: '',
      other_links: [],
      additional_education: [],
      work_experiences: [],
      projects: [],
      activities_awards: [],
      detailed_certifications: [],
    };
    const sparseData = buildSafeResumeDocumentData(sparseProfile, zeroCgpaExt, 'en');
    const model = prepareResumePdfDocumentModel({
      data: sparseData,
      preferences: createCanonicalDefaultPreferences('ats_friendly', 'en'),
      referenceDisplayState: 'upon_request',
    });

    const pdfBuf = await renderModelToBuffer(model);
    assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
    const text = extractTextWithGhostscript(pdfBuf);
    assert.ok(text.includes('Hafiz Bin Ismail'));
    assert.ok(text.includes('Politeknik Kota Kinabalu'));
    assert.ok(text.includes('0.00 / 4.00'));
    assert.equal(text.toUpperCase().includes('WORK EXPERIENCE'), false);
    assert.equal(text.toUpperCase().includes('PROJECTS'), false);
  });
});
