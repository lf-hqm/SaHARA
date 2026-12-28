import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '../../shared/i18n';
import type { Workspace } from '../../shared/recruitment';
import { ApiError, request } from '../../lib/apiClient';
import './portal.css';

const terms: Record<string, string> = {
  Internship: 'Praktikal',
  'Industrial training': 'Latihan industri',
  'Entry-level job': 'Pekerjaan peringkat permulaan',
  'Diploma / TVET job': 'Pekerjaan Diploma / TVET',
  'On-site': 'Di tempat kerja',
  Hybrid: 'Hibrid',
  Remote: 'Jarak jauh',
  'Full-time': 'Sepenuh masa',
  'Part-time': 'Separuh masa',
  Contract: 'Kontrak',
  Trainee: 'Pelatih',
  'Yes / No': 'Ya / Tidak',
  Yes: 'Ya',
  No: 'Tidak',
  'Single choice': 'Satu pilihan',
  'Multiple choice': 'Pelbagai pilihan',
  'Short answer': 'Jawapan pendek',
  Draft: 'Draf',
  Published: 'Diterbitkan',
  Closed: 'Ditutup',
  Archived: 'Diarkibkan',
  Submitted: 'Dihantar',
  'Under review': 'Dalam semakan',
  Shortlisted: 'Disenarai pendek',
  'Interview scheduled': 'Temu duga dijadualkan',
  Offered: 'Tawaran diberikan',
  Placed: 'Ditempatkan',
  Unsuccessful: 'Tidak berjaya',
  Withdrawn: 'Ditarik balik',
  Online: 'Dalam talian',
  'In person': 'Bersemuka',
  'Initial enquiry': 'Pertanyaan awal',
  'Informal relationship': 'Hubungan tidak rasmi',
  'Documentation pending': 'Dokumentasi belum lengkap',
};
export function words(locale: Locale) {
  return {
    l: (en: string, bm: string) => (locale === 'bm' ? bm : en),
    term: (v: string) => (locale === 'bm' ? terms[v] || v : v),
    date: (v: string) =>
      new Date(v).toLocaleDateString(locale === 'bm' ? 'ms-MY' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kuala_Lumpur',
      }),
  };
}
export function problem(code: string, locale: Locale) {
  const { l } = words(locale);
  const messages: Record<string, string> = {
    privacy: l(
      'Remove identity numbers or sensitive questions.',
      'Buang nombor pengenalan atau soalan sensitif.',
    ),
    consent: l(
      'Check account consent and approve sharing before continuing.',
      'Semak persetujuan akaun dan benarkan perkongsian dahulu.',
    ),
    eligibility: l(
      'The company needs current verification and a valid LOI.',
      'Syarikat memerlukan pengesahan semasa dan LOI yang sah.',
    ),
    changed: l(
      'This record has changed or already exists. Refresh the list and review it again.',
      'Rekod telah berubah atau sudah wujud. Muat semula senarai dan semak lagi.',
    ),
    closed: l('Applications are closed.', 'Permohonan telah ditutup.'),
    transition: l(
      'This status change is no longer available.',
      'Perubahan status ini tidak lagi tersedia.',
    ),
    answers: l(
      'Complete the required questions using the available options.',
      'Jawab soalan wajib menggunakan pilihan yang tersedia.',
    ),
    interview: l(
      'Enter a date, time and venue or a valid HTTPS meeting link.',
      'Masukkan tarikh, masa dan tempat atau pautan HTTPS yang sah.',
    ),
    questions: l(
      'Check each question and provide 2–12 distinct choices for choice questions.',
      'Semak soalan dan berikan 2–12 pilihan berbeza untuk soalan pilihan.',
    ),
    dates: l(
      'Set a current or future deadline and a start date on or after it.',
      'Tetapkan tarikh tutup hari ini atau selepasnya dan tarikh mula pada atau selepas tarikh tutup.',
    ),
    fields: l(
      'Check the title, headcount and field lengths.',
      'Semak tajuk, bilangan dan panjang medan.',
    ),
    incomplete: l(
      'Complete all required job fields before publishing.',
      'Lengkapkan semua medan wajib sebelum penerbitan.',
    ),
    profile: l(
      'Complete your name and email in My Profile.',
      'Lengkapkan nama dan e-mel di Profil Saya.',
    ),
    denied: l(
      'Access is unavailable. Check your role or sharing permission.',
      'Akses tidak tersedia. Semak peranan atau kebenaran perkongsian.',
    ),
  };
  return (
    messages[code] ||
    l(
      'Could not complete the request. Check your connection and try again.',
      'Permintaan gagal. Semak sambungan dan cuba lagi.',
    )
  );
}
export const root = '/api/recruitment';
export function useRecruitment(locale: Locale, source: unknown, signOut: () => void) {
  const [data, set] = useState<Workspace | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const seq = useRef(0),
    lock = useRef(false);
  const refresh = useCallback(async () => {
    const stamp = ++seq.current;
    setError('');
    try {
      const w = await request<Workspace>(root);
      if (seq.current === stamp) set(w);
    } catch (e) {
      if (seq.current === stamp) {
        setError('load');
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) set(null);
      }
    }
  }, []);
  useEffect(() => {
    if (source !== null) void refresh();
    return () => {
      seq.current++;
    };
  }, [refresh, source]);
  const post = async (path: string, payload: unknown) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await request(root + '/' + path, { method: 'POST', body: JSON.stringify(payload) });
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof ApiError && e.code ? e.code : 'save');
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const onLogout = async () => {
    try {
      await signOut();
    } catch {
      setError('logout');
      window.scrollTo({ top: 0 });
    }
  };
  return { data, locale, busy, error, post, refresh, onLogout, ...words(locale) };
}
export type Desk = ReturnType<typeof useRecruitment>;
export function Notice({ desk }: { desk: Desk }) {
  const { l, error, busy, data, refresh, locale } = desk;
  if (error === 'logout')
    return (
      <div role="alert" className="hire hire-error">
        {l(
          'Sign-out failed. Your session may still be active.',
          'Log keluar gagal. Sesi anda mungkin masih aktif.',
        )}{' '}
        <button type="button" onClick={desk.onLogout}>
          {l('Retry sign out', 'Cuba log keluar lagi')}
        </button>
      </div>
    );
  if (error)
    return (
      <div className="hire hire-error" role="alert">
        {problem(error, locale)}{' '}
        <button type="button" onClick={refresh}>
          {l('Refresh', 'Muat semula')}
        </button>
      </div>
    );
  if (busy || !data)
    return (
      <div className="hire hire-progress" role="status">
        {busy
          ? l('Saving…', 'Menyimpan…')
          : l('Loading recruitment records…', 'Memuatkan rekod pengambilan…')}
      </div>
    );
  return null;
}
export function useProtectDraft(dirty: boolean, locale: Locale) {
  const message = words(locale).l(
    'Discard your unsaved changes?',
    'Buang perubahan yang belum disimpan?',
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const guard = (e: MouseEvent) => {
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest('button,a') &&
        !target.closest('[data-editing]') &&
        !window.confirm(message)
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', guard, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', guard, true);
    };
  }, [dirty, message]);
  return () => !dirty || window.confirm(message);
}
export function Select({
  label,
  value,
  options,
  change,
  placeholder,
  locale,
}: {
  label: string;
  value: string;
  options: readonly string[];
  change: (v: string) => void;
  placeholder?: string;
  locale: Locale;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {words(locale).term(o)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="hire-empty">{children}</p>;
}
export function Summary({ desk, open }: { desk: Desk; open?: () => void }) {
  const { data: w, l, date } = desk;
  if (!w?.enabled) return null;
  const m = w.metrics,
    student = w.role === 'graduate',
    admin = w.role === 'cedec_admin';
  const count = m.applications + m.referrals;
  const stats: [string, number | string][] = [
    [l('Open positions', 'Jawatan dibuka'), m.vacancies],
    [l('Applications', 'Permohonan'), m.applications],
    [l('Referrals', 'Rujukan'), m.referrals],
    [l('Shortlisted', 'Senarai pendek'), m.shortlisted],
    [l('Interviews', 'Temu duga'), m.interviews],
    [l('Offers', 'Tawaran'), m.offers],
    [l('Placements', 'Penempatan'), m.placed],
    [l('Placement rate', 'Kadar penempatan'), count ? ((100 * m.placed) / count).toFixed(1) + '%' : '—'],
  ];
  const internship = w.stages.filter(
    (s) =>
      ['active_student', 'final_year_student', 'continuing_studies'].includes(s.academic_stage || '') &&
      ['internship', 'open_to_multiple'].includes(s.opportunity_preference || ''),
  ).length;
  const seeking = w.stages.filter(
    (s) =>
      ['fresh_graduate', 'experienced_alumni'].includes(s.academic_stage || '') &&
      ['full_time', 'part_time', 'open_to_multiple'].includes(s.opportunity_preference || ''),
  ).length;
  const statuses: [string, number][] = [
    [l('Awaiting first review', 'Menunggu semakan awal'), m.awaitingReview],
    [l('Under review', 'Dalam semakan'), m.reviewing],
    [l('Shortlisted', 'Disenarai pendek'), m.shortlisted],
    [l('Interview scheduled', 'Temu duga dijadualkan'), m.interviews],
    [l('Offers', 'Tawaran'), m.offers],
    [l('Placed', 'Ditempatkan'), m.placed],
    [l('Unsuccessful', 'Tidak berjaya'), m.unsuccessful],
    [l('Withdrawn', 'Ditarik balik'), m.withdrawn],
  ];
  const unread = w.applications.filter((a) => !a.data.readAt).length;
  const soon = w.jobs
    .filter((j) => j.active)
    .sort((a, b) => a.data.deadline.localeCompare(b.data.deadline))[0];
  return (
    <section className="hire hire-summary">
      <div className="hire-row">
        <h2>
          {student
            ? l('Your opportunities', 'Peluang anda')
            : l('Recruitment overview', 'Ringkasan pengambilan')}
        </h2>
        {open && (
          <button className="accent" onClick={open}>
            {student
              ? l('Browse opportunities', 'Lihat peluang')
              : l('Manage recruitment', 'Urus pengambilan')}
          </button>
        )}
      </div>
      <dl className="hire-metrics">
        {(student ? stats.slice(0, 4) : stats).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {!student &&
        (count ? (
          <>
            <p>
              {l('Awaiting first review', 'Menunggu semakan awal')} <b>{m.awaitingReview}</b> ·{' '}
              {l('Internship and training placements', 'Penempatan praktikal dan latihan industri')}{' '}
              <b>{m.trainingPlacements}</b>
            </p>
            <details>
              <summary>{l('Current recruitment stages', 'Peringkat pengambilan semasa')}</summary>
              {statuses.map(([name, n]) => (
                <div className="stage-row" key={name}>
                  <span>{name}</span>
                  <meter aria-label={name} min={0} max={count} value={n} />
                  <b>{n}</b>
                </div>
              ))}
            </details>
          </>
        ) : (
          <p>{l('No applications or referrals yet.', 'Belum ada permohonan atau rujukan.')}</p>
        ))}
      {admin && (
        <p>
          {l('Registered', 'Berdaftar')} <b>{w.stages.length}</b> ·{' '}
          {l('Current students', 'Pelajar semasa')}{' '}
          <b>
            {
              w.stages.filter((s) =>
                ['active_student', 'final_year_student', 'continuing_studies'].includes(
                  s.academic_stage || '',
                ),
              ).length
            }
          </b>{' '}
          · {l('Graduates', 'Graduan')}{' '}
          <b>
            {
              w.stages.filter((s) =>
                ['fresh_graduate', 'experienced_alumni'].includes(s.academic_stage || ''),
              ).length
            }
          </b>{' '}
          · {l('Students seeking internships', 'Pelajar mencari praktikal')} <b>{internship}</b> ·{' '}
          {l('Graduates seeking jobs', 'Graduan mencari kerja')} <b>{seeking}</b>
        </p>
      )}
      {!student && (
        <small>
          {l(
            'Current statuses. Placement rate divides placements by all applications and referrals, including withdrawals.',
            'Status semasa. Kadar penempatan membahagikan penempatan dengan semua permohonan dan rujukan termasuk penarikan balik.',
          )}
        </small>
      )}
      {student && unread > 0 && (
        <p>
          {l('New application updates', 'Kemas kini permohonan baharu')} · {unread}
        </p>
      )}
      {soon && (
        <p>
          {l('Next deadline', 'Tarikh tutup terdekat')} · {soon.data.title} · {date(soon.data.deadline)}
        </p>
      )}
    </section>
  );
}
