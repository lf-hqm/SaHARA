import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { request } from '../../lib/apiClient';
import { createCanonicalDefaultPreferences } from '../../shared/resumeTemplateDefaults';
import { prepareResumePdfDocumentModel } from '../../shared/resumePdfModel';
import { ResumePreview } from '../resume/ResumePreview';
import type { Referral } from '../../shared/types';
import {
  choices,
  isOpen,
  referralProgress,
  transitions,
  validAnswers,
  type Answers,
  type Interview,
  type Listing,
  type Progress,
  type ReferralReview,
  type Review,
  type SharedCV,
} from '../../shared/recruitment';
import { type Desk, root, problem, Select, useProtectDraft } from './common';

function DocumentView({ cv, desk }: { cv: SharedCV; desk: Desk }) {
  return (
    <div className="hire-document">
      <ResumePreview
        effectivePrefs={createCanonicalDefaultPreferences('ats_friendly', cv.language)}
        data={cv.data}
        uiLocale={desk.locale}
        referenceDisplayState="hidden"
        printableReferences={[]}
      />
    </div>
  );
}
function AccessCV({ desk, id, kind }: { desk: Desk; id: string; kind: 'application' | 'referral' }) {
  const [cv, set] = useState<SharedCV | null>(null),
    [busy, wait] = useState(false),
    [error, warn] = useState(false);
  const live = useRef(true);
  const { l } = desk;
  const url = root + '/cv/' + kind + '/' + encodeURIComponent(id);
  useEffect(() => {
    live.current = true;
    const clear = () => {
      if (document.hidden) set(null);
    };
    document.addEventListener('visibilitychange', clear);
    return () => {
      live.current = false;
      document.removeEventListener('visibilitychange', clear);
    };
  }, []);
  async function view(download: boolean) {
    if (busy) return;
    wait(true);
    warn(false);
    try {
      const fresh = await request<SharedCV>(url);
      if (!live.current) return;
      if (!download) {
        set(fresh);
        return;
      }
      const { generateResumePdfBlob, triggerBrowserPdfDownload } =
        await import('../resume/pdf/generateResumePdf');
      const result = await generateResumePdfBlob(
        prepareResumePdfDocumentModel({
          data: fresh.data,
          preferences: createCanonicalDefaultPreferences('ats_friendly', fresh.language),
          referenceDisplayState: 'hidden',
        }),
      );
      // The candidate may have withdrawn consent while the renderer was working.
      if (
        !live.current ||
        (await request<SharedCV>(url)).fingerprint !== fresh.fingerprint ||
        !live.current
      )
        throw new Error();
      triggerBrowserPdfDownload(result.blob, result.filename);
    } catch {
      set(null);
      warn(true);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="hire-stack">
      <div className="hire-actions">
        <button disabled={busy} onClick={() => (cv ? set(null) : view(false))}>
          {cv ? l('Hide résumé', 'Sembunyikan résumé') : l('View résumé', 'Lihat résumé')}
        </button>
        <button disabled={busy} onClick={() => view(true)}>
          <Download size={16} />
          {busy ? l('Loading…', 'Memuatkan…') : l('Download résumé', 'Muat turun résumé')}
        </button>
      </div>
      {error && (
        <p className="hire-error" role="alert">
          {l(
            'Résumé unavailable. Check permission or retry.',
            'Résumé tidak tersedia. Semak kebenaran atau cuba lagi.',
          )}
        </p>
      )}
      {cv && <DocumentView cv={cv} desk={desk} />}
    </div>
  );
}
export function Apply({
  desk,
  job,
  referral,
  version = 0,
  done,
}: {
  desk: Desk;
  job?: Listing;
  referral?: Referral;
  version?: number;
  done: () => void;
}) {
  const { l, term, locale, post, busy } = desk;
  const [answers, answer] = useState<Answers>({}),
    [cv, set] = useState<SharedCV | null>(null);
  const [consent, approve] = useState(false),
    [error, warn] = useState(''),
    [loading, wait] = useState(false);
  const questions = job?.data.questions ?? [],
    company = job?.company ?? referral?.company_name;
  useProtectDraft(consent || Object.keys(answers).length > 0, locale);
  async function preview() {
    wait(true);
    warn('');
    approve(false);
    try {
      set(await request<SharedCV>(root + '/preview?language=' + locale));
    } catch {
      warn('profile');
    } finally {
      wait(false);
    }
  }
  async function submit() {
    if (!validAnswers(questions, answers)) {
      warn('answers');
      return;
    }
    if (!cv || !consent) return;
    const proof = { consent, language: cv.language, fingerprint: cv.fingerprint };
    const ok = job
      ? await post('apply', { ...proof, job: job.id, version: job.version, answers })
      : await post('referral', { ...proof, id: referral?.id, version, action: 'share' });
    if (ok) done();
  }
  return (
    <fieldset data-editing disabled={busy} className="hire-stack">
      {questions.length > 0 && <h3>{l('Screening questions', 'Soalan saringan')}</h3>}
      {questions.map((q) => {
        const a = answers[q.id] ?? [];
        const update = (values: string[]) => {
          answer({ ...answers, [q.id]: values });
          warn('');
        };
        return (
          <fieldset className="hire-inset" key={q.id}>
            <legend>
              {q.prompt} {q.required ? '*' : l('(optional)', '(pilihan)')}
            </legend>
            {q.type === 'Short answer' ? (
              <textarea
                aria-label={q.prompt}
                maxLength={500}
                rows={3}
                value={a[0] || ''}
                onChange={(e) => update(e.target.value ? [e.target.value] : [])}
              />
            ) : (
              choices(q).map((o) => (
                <label key={o} className="hire-check">
                  <input
                    type={q.type === 'Multiple choice' ? 'checkbox' : 'radio'}
                    name={q.id}
                    checked={a.includes(o)}
                    onChange={(e) =>
                      update(
                        q.type === 'Multiple choice'
                          ? e.target.checked
                            ? [...a, o]
                            : a.filter((x) => x !== o)
                          : [o],
                      )
                    }
                  />
                  {term(o)}
                </label>
              ))
            )}
            {!q.required && a.length > 0 && (
              <button onClick={() => update([])}>{l('Clear answer', 'Kosongkan jawapan')}</button>
            )}
          </fieldset>
        );
      })}
      <h3>{l('Review what you share', 'Semak maklumat yang dikongsi')}</h3>
      <p>
        {l(
          'This copy includes your contact details and profile, without private references. You can revoke future access. Files already downloaded cannot be recalled.',
          'Salinan ini merangkumi maklumat hubungan dan profil tanpa perujuk peribadi. Anda boleh menarik balik akses akan datang. Fail yang telah dimuat turun tidak boleh ditarik balik.',
        )}
      </p>
      <div>
        <button onClick={preview} disabled={loading}>
          {loading
            ? l('Preparing…', 'Menyediakan…')
            : cv
              ? l('Refresh résumé', 'Muat semula résumé')
              : l('Review résumé', 'Semak résumé')}
        </button>
      </div>
      {cv && (
        <>
          <DocumentView desk={desk} cv={cv} />
          <label className="hire-check">
            <input type="checkbox" checked={consent} onChange={(e) => approve(e.target.checked)} />
            {l(
              'I authorise sharing this résumé and my submitted information with ',
              'Saya benarkan perkongsian résumé dan maklumat yang dihantar dengan ',
            )}
            {company}.
          </label>
          <div>
            <button className="primary" disabled={!consent || loading} onClick={submit}>
              {job ? l('Submit application', 'Hantar permohonan') : l('Share résumé', 'Kongsi résumé')}
            </button>
          </div>
        </>
      )}
      {(error || desk.error) && (
        <p className="hire-error" role="alert">
          {problem(error || desk.error, locale)}
        </p>
      )}
    </fieldset>
  );
}
const blank: Interview = { at: '', mode: 'Online', place: '', instructions: '' };
function Meeting({
  desk,
  value,
  change,
}: {
  desk: Desk;
  value: Interview;
  change?: (v: Interview) => void;
}) {
  const { l, term, locale } = desk;
  if (!change)
    return (
      <div className="hire-inset">
        <b>
          {l('Interview', 'Temu duga')} · {value.at.replace('T', ' ')} MYT · {term(value.mode)}
        </b>
        <p>
          {value.mode === 'Online' && value.place.startsWith('https://') ? (
            <a href={value.place} target="_blank" rel="noreferrer">
              {value.place}
            </a>
          ) : (
            value.place
          )}
        </p>
        <p>{value.instructions}</p>
      </div>
    );
  return (
    <div className="hire-grid">
      <label>
        {l('Date and time (Malaysia)', 'Tarikh dan masa (Malaysia)')}
        <input
          type="datetime-local"
          value={value.at}
          onChange={(e) => change({ ...value, at: e.target.value })}
        />
      </label>
      <Select
        locale={locale}
        label={l('Format', 'Format')}
        options={['Online', 'In person']}
        value={value.mode}
        change={(v) => change({ ...value, mode: v as Interview['mode'] })}
      />
      <label>
        {value.mode === 'Online'
          ? l('Meeting link (HTTPS)', 'Pautan mesyuarat (HTTPS)')
          : l('Venue', 'Tempat')}
        <input
          value={value.place}
          maxLength={400}
          onChange={(e) => change({ ...value, place: e.target.value })}
        />
      </label>
      <label>
        {l('Instructions for candidate', 'Arahan kepada calon')}
        <textarea
          maxLength={1000}
          value={value.instructions}
          onChange={(e) => change({ ...value, instructions: e.target.value })}
        />
      </label>
    </div>
  );
}

function Decision({
  desk,
  a,
  extra,
  referral,
}: {
  desk: Desk;
  a?: Review;
  extra?: ReferralReview;
  referral?: Referral;
}) {
  const { l, locale, busy, post } = desk;
  const original = a?.state ?? referralProgress[referral!.status];
  const [status, select] = useState<Progress>(original),
    [notes, write] = useState(a?.data.notes ?? extra?.notes ?? '');
  const [meeting, change] = useState(a?.data.interview ?? extra?.interview ?? blank),
    [dirty, mark] = useState(false);
  useProtectDraft(dirty, locale);
  async function save() {
    if (
      (status === 'Placed' || status === 'Unsuccessful') &&
      status !== original &&
      !confirm(
        l(
          'Record this final outcome and end résumé access?',
          'Sahkan keputusan akhir dan tamatkan akses résumé?',
        ),
      )
    )
      return;
    const updates = { notes, interview: status === 'Interview scheduled' ? meeting : null };
    const ok = a
      ? await post('application', { ...updates, id: a.id, version: a.version, state: status })
      : await post('referral', { ...updates, id: referral!.id, version: extra?.version || 0 });
    if (ok) mark(false);
  }
  return (
    <fieldset data-editing className="hire-stack" disabled={busy} onChange={() => mark(true)}>
      {a && (
        <Select
          locale={locale}
          label={l('Recruitment status', 'Status pengambilan')}
          value={status}
          options={[original, ...transitions[original]]}
          change={(v) => select(v as Progress)}
        />
      )}
      {status === 'Interview scheduled' && <Meeting desk={desk} value={meeting} change={change} />}
      <label>
        {l('Private employer notes', 'Nota peribadi majikan')}
        <textarea rows={3} value={notes} maxLength={2000} onChange={(e) => write(e.target.value)} />
      </label>
      <div>
        <button className="primary" disabled={!dirty} onClick={save}>
          {l('Save review', 'Simpan semakan')}
        </button>
      </div>
      {desk.error && (
        <p role="alert" className="hire-error">
          {problem(desk.error, locale)}
        </p>
      )}
    </fieldset>
  );
}
export function ApplicationDetail({ desk, a }: { desk: Desk; a: Review }) {
  const { l, date, term, post, busy } = desk;
  const employer = desk.data?.role === 'employer';
  const modify = (action: string) => {
    if (
      action === 'read' ||
      confirm(
        l(
          'Continue? Previously downloaded copies cannot be recalled.',
          'Teruskan? Salinan yang telah dimuat turun tidak boleh ditarik balik.',
        ),
      )
    )
      void post('application', { id: a.id, version: a.version, action });
  };
  return (
    <section className="hire-panel hire-stack">
      <h2>{employer ? a.data.name : a.data.title}</h2>
      <p>
        {employer ? a.data.title : a.company} · {date(a.created_at)}
      </p>
      <ol className="hire-history">
        {a.data.history.map((e) => (
          <li key={e.at}>
            <b>{term(e.status)}</b> · {date(e.at)}
          </li>
        ))}
      </ol>
      {a.data.interview && <Meeting desk={desk} value={a.data.interview} />}
      {a.data.questions.length > 0 && (
        <>
          <h3>{l('Screening answers', 'Jawapan saringan')}</h3>
          <dl>
            {a.data.questions.map((q) => (
              <div className="hire-answer" key={q.id}>
                <dt>{q.prompt}</dt>
                <dd>{a.data.answers[q.id]?.map(term).join(', ') || '—'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {employer ? (
        <>
          {a.shared ? (
            <AccessCV desk={desk} kind="application" id={a.id} />
          ) : (
            <p>{l('Résumé access is off.', 'Akses résumé ditutup.')}</p>
          )}
          {isOpen(a.state) ? <Decision desk={desk} a={a} /> : <p>{a.data.notes}</p>}
        </>
      ) : (
        <div className="hire-actions">
          {!a.data.readAt && (
            <button disabled={busy} onClick={() => modify('read')}>
              {l('Mark as read', 'Tandakan dibaca')}
            </button>
          )}
          {isOpen(a.state) && (
            <>
              {a.shared ? (
                <button disabled={busy} onClick={() => modify('revoke')}>
                  {l('Revoke résumé access', 'Tarik balik akses résumé')}
                </button>
              ) : (
                <p>{l('Résumé access is off.', 'Akses résumé ditutup.')}</p>
              )}
              <button disabled={busy} onClick={() => modify('withdraw')}>
                {l('Withdraw application', 'Tarik balik permohonan')}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
export function ReferralPanel({ desk, r }: { desk: Desk; r: Referral }) {
  const { data, l, date, post } = desk;
  if (!data?.enabled) return null;
  const extra = data.extras.find((x) => x.id === r.id);
  const active = isOpen(referralProgress[r.status]),
    employer = data.role === 'employer';
  return (
    <details className="hire hire-detail">
      <summary>
        {l('Résumé and interview', 'Résumé dan temu duga')} · {date(r.updated_at)}
      </summary>
      <div className="hire-stack" key={`${extra?.version ?? 0}-${r.status}`}>
        {extra?.interview && <Meeting desk={desk} value={extra.interview} />}
        {employer ? (
          <>
            {extra?.shared ? (
              <AccessCV desk={desk} kind="referral" id={r.id} />
            ) : (
              <p>{l('No shared résumé.', 'Tiada résumé dikongsi.')}</p>
            )}
            {active && data.eligible && <Decision desk={desk} extra={extra} referral={r} />}
          </>
        ) : (
          (active || extra?.shared) &&
          (extra?.shared ? (
            <button
              disabled={desk.busy}
              onClick={() => {
                if (
                  confirm(
                    l(
                      'Revoke future access? Existing downloads cannot be recalled.',
                      'Tarik balik akses akan datang? Muat turun lalu tidak boleh ditarik balik.',
                    ),
                  )
                )
                  void post('referral', { id: r.id, version: extra.version, action: 'revoke' });
              }}
            >
              {l('Revoke résumé access', 'Tarik balik akses résumé')}
            </button>
          ) : (
            <Apply desk={desk} referral={r} version={extra?.version} done={() => {}} />
          ))
        )}
      </div>
    </details>
  );
}
