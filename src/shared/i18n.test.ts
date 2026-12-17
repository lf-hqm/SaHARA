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
  assert.equal(TRANSLATIONS.bm.nav.forGraduates, 'Untuk Graduan');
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
    'Hanya majikan yang mempunyai rekod semakan institusi dan rujukan Surat Hasrat (LOI) boleh menerima rujukan graduan.'
  );
  assert.equal(TRANSLATIONS.bm.workflowBridge.card3Title, 'Rujukan Terus yang Boleh Dipantau');
  assert.equal(
    TRANSLATIONS.bm.workflowBridge.card3Desc,
    'Pantau perkembangan daripada peringkat rujukan hingga penempatan kerja dengan maklumat yang jelas untuk graduan, pegawai pusat kerjaya dan pasukan sumber manusia.'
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

  assert.equal(TRANSLATIONS.en.demoModal.launchGrad, 'Launch Graduate Demo');
  assert.equal(TRANSLATIONS.bm.demoModal.launchGrad, 'Mulakan Demo Graduan');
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
