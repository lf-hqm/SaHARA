import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  getDemandStatusLabel,
  getEmploymentStatusLabel,
  getReferralStatusLabel,
  interpolate,
  localizeErrorMessage,
  translate,
} from './i18n';
import { OFFICIAL_SOCIAL_HANDLE, OFFICIAL_SOCIAL_LINKS } from './social';

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [];
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => collectKeys(item, `${prefix}[${idx}]`));
  }
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(next);
    } else if (v && typeof v === 'object') {
      keys.push(...collectKeys(v, next));
    }
  }
  return keys;
}

function getValueAt(obj: unknown, path: string): unknown {
  let curr: unknown = obj;
  for (const part of path.split('.')) {
    const match = part.match(/^(\w+)\[(\d+)\]$/);
    if (match) {
      const [, key, idx] = match;
      curr = (curr as Record<string, unknown[]>)[key]?.[Number(idx)];
    } else {
      curr = (curr as Record<string, unknown>)[part];
    }
  }
  return curr;
}

test('EN and BM translation dictionaries have 100% matching keys and non-empty strings', () => {
  const enKeys = collectKeys(TRANSLATIONS.en).sort();
  const bmKeys = collectKeys(TRANSLATIONS.bm).sort();
  assert.deepEqual(bmKeys, enKeys);

  for (const key of enKeys) {
    const enVal = getValueAt(TRANSLATIONS.en, key);
    const bmVal = getValueAt(TRANSLATIONS.bm, key);
    assert.equal(typeof enVal, 'string', `Missing EN string for ${key}`);
    assert.equal(typeof bmVal, 'string', `Missing BM string for ${key}`);
    assert.ok((enVal as string).trim().length > 0, `Empty EN string for ${key}`);
    assert.ok((bmVal as string).trim().length > 0, `Empty BM string for ${key}`);
  }
});

test('Standardised homepage and UI terminology matches Malaysian Bahasa Melayu specification', () => {
  assert.equal(TRANSLATIONS.bm.nav.home, 'Utama');
  assert.equal(TRANSLATIONS.bm.nav.howItWorks, 'Cara Platform Berfungsi');
  assert.equal(TRANSLATIONS.bm.nav.forGraduates, 'Untuk Graduan/Pelajar');
  assert.equal(TRANSLATIONS.bm.nav.forCareerCentres, 'Pusat Kerjaya');
  assert.equal(TRANSLATIONS.bm.nav.forEmployers, 'Untuk Majikan');
  assert.equal(TRANSLATIONS.bm.nav.signIn, 'Log Masuk');
  assert.equal(TRANSLATIONS.bm.common.signOut, 'Log Keluar');
  assert.equal(TRANSLATIONS.bm.common.clearFilters, 'Kosongkan Penapis');
  assert.equal(TRANSLATIONS.bm.common.downloadReport, 'Muat Turun Laporan');
  assert.equal(TRANSLATIONS.bm.faq.title, 'Soalan Lazim');

  assert.equal(TRANSLATIONS.bm.workflowBridge.card1Title, 'Profil Kompetensi Boleh Guna Semula');
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.card1Desc,
    'Kemahiran, projek tahun akhir, latihan industri serta status pekerjaan atau kerja gig terkini dalam satu rekod.'
  );
  assert.equal(TRANSLATIONS.bm.workflowBridge.card2Title, 'Pengesahan oleh Pusat Kerjaya');
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.card2Desc,
    'Hanya majikan yang mempunyai rekod semakan institusi dan rujukan Surat Hasrat (LOI) boleh menerima rujukan graduan dan pelajar.'
  );
  assert.equal(TRANSLATIONS.bm.workflowBridge.card3Title, 'Rujukan Terus yang Boleh Dipantau');
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.card3Desc,
    'Pantau perkembangan daripada peringkat rujukan hingga penempatan kerja dengan maklumat yang jelas untuk graduan, pelajar, pegawai pusat kerjaya dan pasukan sumber manusia.'
  );
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.footerLeft,
    'Penghubung berstruktur antara institusi pendidikan di Sabah dengan majikan yang telah disahkan.'
  );
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.footerRightLive,
    'Dibangunkan untuk pusat kerjaya universiti dan kolej di seluruh Sabah.'
  );

  // Official brand expansion preserved unchanged
  assert.equal(TRANSLATIONS.bm.hero.kicker, 'Sabah Hiring & Alignment for Ready Academics');
});

test('Display-only enum translators preserve internal values while translating UI labels', () => {
  assert.equal(getEmploymentStatusLabel('Looking for STEM/TVET Job', 'bm'), 'Sedang Mencari Pekerjaan');
  assert.equal(getEmploymentStatusLabel('Working in Field', 'bm'), 'Bekerja dalam Bidang Pengajian');
  assert.equal(getEmploymentStatusLabel('Working Outside Field', 'bm'), 'Bekerja di Luar Bidang Pengajian');
  assert.equal(getEmploymentStatusLabel('Self-Employed / Freelance / Gig Work', 'bm'), 'Bekerja Sendiri / Kerja Gig');
  assert.equal(getEmploymentStatusLabel('Continuing Studies', 'bm'), 'Melanjutkan Pengajian');

  assert.equal(getReferralStatusLabel('Shortlisted', 'bm'), 'Disenarai Pendek');
  assert.equal(getReferralStatusLabel('Interview Scheduled', 'bm'), 'Temu Duga Dijadualkan');
  assert.equal(getReferralStatusLabel('Offer Extended', 'bm'), 'Tawaran Pekerjaan Diberikan');
  assert.equal(getReferralStatusLabel('Placed', 'bm'), 'Berjaya Mendapat Pekerjaan');

  assert.equal(getDemandStatusLabel('Under Review', 'bm'), 'Menunggu Semakan');
});

test('translate, interpolate, date formatting, and error localisation work with fallback safety', () => {
  assert.equal(interpolate('Showing {shown} of {total}', { shown: 3, total: 12 }), 'Showing 3 of 12');
  assert.equal(translate('bm', 'gradPortal.welcomeHeading', { name: 'Aisyah' }), 'Selamat datang, Aisyah! Mari lengkapkan profil kerjaya anda.');
  assert.equal(translate('bm', 'nonexistent.key'), '');
  assert.equal(formatLocalizedDate(null, 'bm'), 'Belum direkodkan');
  assert.equal(formatLocalizedDate(null, 'en'), 'Not recorded yet');
  assert.ok(localizeErrorMessage('Invalid email or password', 'bm').includes('tidak sah'));
});

test('Homepage demo button, Experience SaHARA modal, and in-dashboard demo controls match EN and BM terminology', () => {
  assert.equal(TRANSLATIONS.en.hero.tryLiveDemo, 'Try Live Demo');
  assert.equal(TRANSLATIONS.bm.hero.tryLiveDemo, 'Cuba Demo Interaktif');

  assert.equal(TRANSLATIONS.en.demoModal.title, 'Experience SaHARA');
  assert.equal(TRANSLATIONS.bm.demoModal.title, 'Terokai SaHARA');

  assert.equal(TRANSLATIONS.en.demoModal.launchGrad, 'Launch Graduate/Student Demo');
  assert.equal(TRANSLATIONS.bm.demoModal.launchGrad, 'Mulakan Demo Graduan/Pelajar');
  assert.equal(TRANSLATIONS.en.demoModal.launchOfficer, 'Launch Career Centre Demo');
  assert.equal(TRANSLATIONS.bm.demoModal.launchOfficer, 'Mulakan Demo Pusat Kerjaya');
  assert.equal(TRANSLATIONS.en.demoModal.launchEmployer, 'Launch Employer Demo');
  assert.equal(TRANSLATIONS.bm.demoModal.launchEmployer, 'Mulakan Demo Majikan');

  assert.equal(TRANSLATIONS.en.demoModal.signInBtn, 'Try a Demo Account');
  assert.equal(TRANSLATIONS.bm.demoModal.signInBtn, 'Cuba Akaun Demo');

  assert.equal(
    TRANSLATIONS.en.demoBar.bannerText,
    'Demo Mode — You are exploring fictional sample data. Changes do not affect live records.'
  );
  assert.equal(
    TRANSLATIONS.bm.demoBar.bannerText,
    'Mod Demo — Anda sedang meneroka data contoh rekaan. Perubahan tidak menjejaskan rekod sebenar.'
  );
  assert.equal(TRANSLATIONS.en.demoBar.switchRole, 'Switch Demo Role');
  assert.equal(TRANSLATIONS.bm.demoBar.switchRole, 'Tukar Peranan Demo');
  assert.equal(TRANSLATIONS.en.demoBar.resetData, 'Reset Demo Data');
  assert.equal(TRANSLATIONS.bm.demoBar.resetData, 'Tetapkan Semula Data Demo');
  assert.equal(TRANSLATIONS.en.demoBar.exitDemo, 'Exit Demo');
  assert.equal(TRANSLATIONS.bm.demoBar.exitDemo, 'Keluar daripada Demo');
});

test('Graduate registration Confirm Password translations match exact EN and BM copy', () => {
  assert.equal(TRANSLATIONS.en.wizard.confirmPasswordLabel, 'Confirm Password');
  assert.equal(TRANSLATIONS.en.wizard.confirmPasswordPlaceholder, 'Re-enter your password');
  assert.equal(TRANSLATIONS.en.wizard.errConfirmPasswordRequired, 'Please confirm your password.');
  assert.equal(TRANSLATIONS.en.wizard.errPasswordMismatch, 'Passwords do not match.');
  assert.equal(TRANSLATIONS.en.wizard.passwordsMatch, 'Passwords match.');
  assert.equal(TRANSLATIONS.en.wizard.showConfirmPasswordAria, 'Show confirm password');
  assert.equal(TRANSLATIONS.en.wizard.hideConfirmPasswordAria, 'Hide confirm password');

  assert.equal(TRANSLATIONS.bm.wizard.confirmPasswordLabel, 'Sahkan Kata Laluan');
  assert.equal(TRANSLATIONS.bm.wizard.confirmPasswordPlaceholder, 'Masukkan semula kata laluan anda');
  assert.equal(TRANSLATIONS.bm.wizard.errConfirmPasswordRequired, 'Sila sahkan kata laluan anda.');
  assert.equal(TRANSLATIONS.bm.wizard.errPasswordMismatch, 'Kata laluan tidak sepadan.');
  assert.equal(TRANSLATIONS.bm.wizard.passwordsMatch, 'Kata laluan sepadan.');
  assert.equal(TRANSLATIONS.bm.wizard.showConfirmPasswordAria, 'Papar pengesahan kata laluan');
  assert.equal(TRANSLATIONS.bm.wizard.hideConfirmPasswordAria, 'Sembunyikan pengesahan kata laluan');
});

test('Inline form validation translations and BM server error mappings are present in EN and BM', () => {
  assert.equal(TRANSLATIONS.en.wizard.errEmailRequired, 'Please enter your personal email address.');
  assert.equal(TRANSLATIONS.bm.wizard.errEmailRequired, 'Sila masukkan alamat e-mel peribadi anda.');
  assert.equal(TRANSLATIONS.en.wizard.errPasswordRequired, 'Please create a password.');
  assert.equal(TRANSLATIONS.bm.wizard.errPasswordRequired, 'Sila cipta kata laluan.');
  assert.ok(TRANSLATIONS.en.wizard.errExpectedSalary.includes('RM 0'));
  assert.ok(TRANSLATIONS.bm.wizard.errExpectedSalary.includes('RM 0'));

  assert.ok(TRANSLATIONS.bm.cedecPortal.errCompanyName.length > 0);
  assert.ok(TRANSLATIONS.bm.cedecPortal.errContactEmail.length > 0);
  assert.ok(TRANSLATIONS.bm.employerPortal.errHeadcount.includes('200'));

  assert.ok(
    localizeErrorMessage('A company record with this name already exists.', 'bm').includes(
      'Rekod syarikat dengan nama ini sudah wujud'
    )
  );
  assert.ok(
    localizeErrorMessage(
      'Please enter a valid whole-number expected monthly salary between RM 0 and RM 1,000,000.',
      'bm'
    ).includes('RM 1,000,000')
  );
  assert.ok(
    localizeErrorMessage('Please enter a valid number of candidates needed (1–200).', 'bm').includes(
      'bilangan calon diperlukan'
    )
  );
  assert.ok(
    localizeErrorMessage(
      'The email or password you entered does not match our records. Please check your details and try again.',
      'bm'
    ).includes('tidak sepadan dengan rekod kami')
  );
});

test('Official KiNaTECH social media configuration and EN/BM translations match exact URLs and accessible labels', () => {
  assert.equal(OFFICIAL_SOCIAL_HANDLE, '@sahara_kinatech');
  assert.equal(OFFICIAL_SOCIAL_LINKS.length, 3);

  const byId = Object.fromEntries(OFFICIAL_SOCIAL_LINKS.map((link) => [link.id, link]));
  assert.equal(
    byId.tiktok.url,
    'https://www.tiktok.com/@sahara_kinatech?_r=1&_t=ZS-9CLQmnkCGl4'
  );
  assert.equal(
    byId.instagram.url,
    'https://www.instagram.com/sahara_kinatech?knvt=MTJ0dnozemFsdWFseQ=='
  );
  assert.equal(
    byId.whatsapp.url,
    'https://whatsapp.com/channel/0029VbEl6jq0gcfIyseX8y3m'
  );
  assert.equal(byId.tiktok.handle, '@sahara_kinatech');
  assert.equal(byId.instagram.handle, '@sahara_kinatech');
  assert.ok(byId.whatsapp.url.startsWith('https://whatsapp.com/channel/'));

  assert.equal(TRANSLATIONS.en.social.connectHeading, 'Connect with Us');
  assert.equal(TRANSLATIONS.bm.social.connectHeading, 'Hubungi Kami');
  assert.equal(TRANSLATIONS.en.social.stayConnectedHeading, 'Stay Connected with SaHARA');
  assert.equal(TRANSLATIONS.bm.social.stayConnectedHeading, 'Kekal Berhubung dengan SaHARA');

  for (const link of OFFICIAL_SOCIAL_LINKS) {
    assert.ok(TRANSLATIONS.en.social[link.ariaLabelKey].length > 0);
    assert.ok(TRANSLATIONS.bm.social[link.ariaLabelKey].length > 0);
  }
});

test('FIX-10 & Step 5B.1: Inclusive Graduate/Student and Graduan/Pelajar terminology, exact role card copy, preserved institutional terms, and new BM error patterns', () => {
  // Exact approved Role Selection Card copy (EN & BM)
  assert.equal(TRANSLATIONS.en.auth.gradRoleLabel, 'Graduate/Student');
  assert.equal(
    TRANSLATIONS.en.auth.gradRoleDesc,
    'Build your professional profile, explore career and internship opportunities, create your resume and connect with employers.'
  );
  assert.equal(TRANSLATIONS.bm.auth.gradRoleLabel, 'Graduan/Pelajar');
  assert.equal(
    TRANSLATIONS.bm.auth.gradRoleDesc,
    'Bina profil profesional anda, terokai peluang kerjaya dan latihan industri, hasilkan resume dan berhubung dengan majikan.'
  );

  // Inclusive labels across navigation, portals, wizard, and demo modal
  assert.equal(TRANSLATIONS.en.nav.forGraduates, 'For Graduates/Students');
  assert.equal(TRANSLATIONS.en.gradPortal.portalLabel, 'Graduate/Student Portal');
  assert.equal(TRANSLATIONS.bm.gradPortal.portalLabel, 'Portal Graduan/Pelajar');
  assert.equal(TRANSLATIONS.en.cedecNav.graduates, 'Graduates/Students');
  assert.equal(TRANSLATIONS.bm.cedecNav.graduates, 'Graduan/Pelajar');
  assert.equal(TRANSLATIONS.en.cedecPortal.gradDbKicker, 'Graduate/Student Directory');
  assert.equal(TRANSLATIONS.bm.cedecPortal.gradDbKicker, 'Direktori Graduan/Pelajar');
  assert.equal(TRANSLATIONS.en.wizard.completeProfileBtn, 'Complete My Profile');
  assert.equal(TRANSLATIONS.bm.wizard.completeProfileBtn, 'Lengkapkan Profil Saya');

  // Academic & institutional terms preserved intact
  assert.equal(TRANSLATIONS.en.wizard.gradYearLabel, 'Graduation Year');
  assert.equal(TRANSLATIONS.bm.wizard.gradYearLabel, 'Tahun Graduasi');
  assert.equal(TRANSLATIONS.en.hero.kicker, 'Sabah Hiring & Alignment for Ready Academics');
  assert.equal(TRANSLATIONS.en.cedecPortal.kpiTotalGrads, 'Total Graduate Profiles');

  // New Step 5B.1 UI labels & BM backend error translations
  assert.equal(TRANSLATIONS.en.gradPortal.resumeLanguagesHeading, 'Languages');
  assert.equal(TRANSLATIONS.bm.gradPortal.resumeLanguagesHeading, 'Bahasa');
  assert.ok(TRANSLATIONS.en.wizard.careerSummaryGuidance.length > 10);
  assert.ok(TRANSLATIONS.bm.wizard.careerSummaryGuidance.length > 10);
  assert.ok(
    localizeErrorMessage('Only the profile owner can edit this personal profile.', 'bm').includes(
      'Hanya pemilik profil dibenarkan'
    )
  );
  assert.ok(
    localizeErrorMessage(
      'Please select a valid graduation year between 1980 and 2035.',
      'bm'
    ).includes('1980 hingga 2035')
  );
  assert.ok(
    localizeErrorMessage('Career summary must be 1,000 characters or fewer.', 'bm').includes(
      'melebihi had aksara'
    )
  );
});




