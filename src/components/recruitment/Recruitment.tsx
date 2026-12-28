import React, { useState } from 'react';
import { ArrowLeft, Bookmark, ChevronRight, MapPin, Plus, RefreshCw } from 'lucide-react';
import { categories, opportunities, type Listing, type JobState } from '../../shared/recruitment';
import { type Desk, Empty, Select, problem } from './common';
import { JobEditor } from './JobEditor';
import { ApplicationDetail, Apply } from './Review';

function poster(desk: Desk, j: Listing) {
  const { l, term, date } = desk,
    d = j.data;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#0D2942';
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = '#FFBF24';
  ctx.fillRect(70, 86, 76, 10);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('SaHARA', 70, 177);
  ctx.fillStyle = '#8CE6DB';
  ctx.font = '36px sans-serif';
  ctx.fillText(j.company, 70, 303, 940);
  const lines = (text: string, y: number, size: number) => {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + size + 'px sans-serif';
    let line = '';
    for (const word of text.split(/\s+/)) {
      if (line && ctx.measureText(line + ' ' + word).width > 940) {
        ctx.fillText(line, 70, y, 940);
        line = '';
        y += size * 1.23;
      }
      line += (line ? ' ' : '') + word;
    }
    ctx.fillText(line, 70, y, 940);
  };
  lines(d.title, 430, d.title.length > 65 ? 48 : 68);
  ctx.font = '38px sans-serif';
  ctx.fillStyle = '#fff';
  [
    term(d.opportunity) + ' · ' + d.category,
    d.location + ' · ' + term(d.arrangement),
    d.qualification,
  ].forEach((s, i) => ctx.fillText(s, 70, 850 + i * 70, 940));
  ctx.fillStyle = '#FFBF24';
  ctx.fillText(l('Apply by ', 'Mohon sebelum ') + date(d.deadline), 70, 1150);
  ctx.fillStyle = '#fff';
  ctx.font = '32px sans-serif';
  ctx.fillText(
    l('Sign in to SaHARA and open Opportunities', 'Log masuk ke SaHARA dan buka Peluang'),
    70,
    1260,
  );
  const a = document.createElement('a');
  a.download = 'SaHARA-' + j.id + '.png';
  a.href = canvas.toDataURL();
  a.click();
}
export function VacancyAnnouncements({ desk }: { desk: Desk }) {
  const { data, l, date } = desk;
  if (!data?.enabled || data.role !== 'cedec_admin') return null;
  return (
    <details className="hire hire-panel">
      <summary>
        {l('Vacancy announcements', 'Hebahan kekosongan')} · {data.jobs.length}
      </summary>
      {!data.jobs.length && <Empty>{l('No active advertisements.', 'Tiada iklan aktif.')}</Empty>}
      {data.jobs.map((j) => (
        <div className="hire-row hire-detail" key={j.id}>
          <div>
            <strong>{j.data.title}</strong>
            <small>
              {j.company} · {j.data.location} · {date(j.data.deadline)}
            </small>
          </div>
          <div className="hire-actions">
            <a
              target="_blank"
              rel="noopener"
              href={'#opportunity=' + encodeURIComponent(j.id)}
              onClick={(event) => {
                event.preventDefault();
                window.prompt(
                  l('Copy the graduate link', 'Salin pautan graduan'),
                  event.currentTarget.href,
                );
              }}
            >
              {l('Share link', 'Kongsi pautan')}
            </a>
            <button onClick={() => poster(desk, j)}>{l('Download poster', 'Muat turun poster')}</button>
          </div>
        </div>
      ))}
    </details>
  );
}
function JobInfo({
  desk,
  j,
  employer,
  edit,
  done,
}: {
  desk: Desk;
  j: Listing;
  employer: boolean;
  edit: (duplicate: boolean) => void;
  done: (message: string) => void;
}) {
  const { l, term, date, data: w, post, busy } = desk,
    d = j.data;
  const [message, say] = useState('');
  const saved = w?.saved.includes(j.id);
  async function change(state: JobState) {
    if (!confirm(l('Confirm new status', 'Sahkan status baharu') + ' · ' + term(state) + '?')) return;
    if (await post('jobs', { id: j.id, version: j.version, state, data: d }))
      done(l('Advertisement updated', 'Iklan dikemas kini'));
  }
  async function share() {
    try {
      await navigator.clipboard.writeText(
        location.origin + location.pathname + '#opportunity=' + encodeURIComponent(j.id),
      );
      say(
        l(
          'Link copied. Candidates must sign in to open it.',
          'Pautan disalin. Calon mesti log masuk untuk membukanya.',
        ),
      );
    } catch {
      say(l('Clipboard unavailable.', 'Papan klip tidak tersedia.'));
    }
  }
  return (
    <article className="hire-panel hire-stack">
      <div>
        <p className="hire-company">{j.company}</p>
        <h2>{d.title}</h2>
      </div>
      <p>
        {[term(d.opportunity), d.category, d.department, term(d.contract), term(d.arrangement)]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>
        <MapPin size={16} className="inline" /> {d.location} · {d.headcount} {l('positions', 'jawatan')}{' '}
        {d.salary && ' · ' + d.salary}
      </p>
      <div className="hire-inset">
        {d.deadline && (
          <b>
            {l('Apply by ', 'Mohon sebelum ')}
            {date(d.deadline)} (MYT)
          </b>
        )}{' '}
        {d.start && ' · ' + l('Starts ', 'Mula ') + date(d.start)} {d.duration && ' · ' + d.duration}
      </div>
      {[
        [l('Job description', 'Penerangan jawatan'), d.description],
        [l('Daily responsibilities', 'Tanggungjawab harian'), d.responsibilities],
        [l('Specific requirements', 'Syarat khusus'), d.requirements],
        [l('Qualification', 'Kelayakan'), d.qualification],
        [l('Skills', 'Kemahiran'), d.skills],
      ].map(
        ([label, v]) =>
          v && (
            <div key={label}>
              <h3>{label}</h3>
              <p>{v}</p>
            </div>
          ),
      )}
      {employer && d.questions.length > 0 && (
        <div>
          <h3>{l('Screening questions', 'Soalan saringan')}</h3>
          {d.questions.map((q) => (
            <p key={q.id}>
              {q.prompt} {q.required ? '*' : ''} · {term(q.type)} {q.options.join(' / ')}
            </p>
          ))}
        </div>
      )}
      <fieldset disabled={busy} className="hire-actions">
        {employer && w?.eligible && (
          <>
            {j.state !== 'Archived' && (
              <button className="primary" onClick={() => edit(false)}>
                {l('Edit advertisement', 'Sunting iklan')}
              </button>
            )}
            {['Draft', 'Closed'].includes(j.state) && (
              <button onClick={() => change('Published')}>{l('Publish', 'Terbitkan')}</button>
            )}
            {j.state === 'Published' && (
              <button onClick={() => change('Closed')}>
                {l('Close applications', 'Tutup permohonan')}
              </button>
            )}
            {['Draft', 'Closed'].includes(j.state) && (
              <button onClick={() => change('Archived')}>{l('Archive', 'Arkibkan')}</button>
            )}
            <button onClick={() => edit(true)}>{l('Duplicate', 'Gandakan')}</button>
            {j.active && (
              <button onClick={() => poster(desk, j)}>
                {l('Download poster', 'Muat turun poster')}
              </button>
            )}
          </>
        )}
        {!employer && (
          <button aria-pressed={saved} onClick={() => post('saved', { job: j.id, saved: !saved })}>
            <Bookmark size={16} />
            {saved ? l('Remove bookmark', 'Buang penanda') : l('Save opportunity', 'Simpan peluang')}
          </button>
        )}
        {j.active && <button onClick={share}>{l('Copy link', 'Salin pautan')}</button>}
      </fieldset>
      {message && <p role="status">{message}</p>}
      {!employer &&
        (w?.applications.some((a) => a.job_id === j.id) ? (
          <p>
            {l(
              'Already applied. See My applications for updates.',
              'Sudah memohon. Lihat Permohonan saya untuk perkembangan.',
            )}
          </p>
        ) : (
          <Apply
            desk={desk}
            job={j}
            done={() =>
              done(
                l(
                  'Application submitted. Track it under My applications.',
                  'Permohonan dihantar. Semak di Permohonan saya.',
                ),
              )
            }
          />
        ))}
    </article>
  );
}

export function Recruitment({
  desk,
  company = '',
  initial = '',
}: {
  desk: Desk;
  company?: string;
  initial?: string;
}) {
  const { data: w, l, term, date, refresh, busy, locale } = desk;
  const [tab, setTab] = useState('jobs'),
    [id, choose] = useState(initial),
    [mode, setMode] = useState('view'),
    [message, say] = useState('');
  const [query, search] = useState(''),
    [category, discipline] = useState(''),
    [opportunity, type] = useState(''),
    [city, place] = useState(''),
    [qual, level] = useState(''),
    [skill, competency] = useState(''),
    [co, firm] = useState(''),
    [deadline, by] = useState('');
  const [question, prompt] = useState(''),
    [answer, value] = useState(''),
    [jobId, filterJob] = useState('');
  if (!w?.enabled) return null;
  const employer = w.role === 'employer',
    jobs = tab === 'jobs' || tab === 'saved';
  const listing = w.jobs.find((j) => j.id === id),
    app = w.applications.find((a) => a.id === id);
  const tabs = [
    [
      'jobs',
      employer
        ? l('My job advertisements', 'Iklan jawatan saya')
        : l('Browse opportunities', 'Lihat peluang'),
    ],
    ['applications', employer ? l('Applicants', 'Pemohon') : l('My applications', 'Permohonan saya')],
    employer ? ['shortlist', l('Shortlisted', 'Senarai pendek')] : ['saved', l('Saved', 'Disimpan')],
  ];
  function reset() {
    search('');
    discipline('');
    type('');
    place('');
    level('');
    competency('');
    firm('');
    by('');
    prompt('');
    value('');
    filterJob('');
  }
  function go(key: string) {
    choose(key);
    say('');
    setMode('view');
    window.scrollTo({ top: 0 });
  }
  function done(text: string) {
    go('');
    say(text);
    reset();
  }
  const matches = (s: string, q: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const fields = (label: string, v: string, set: (v: string) => void, kind = 'search') => (
    <label>
      {label}
      <input type={kind} value={v} onChange={(e) => set(e.target.value)} />
    </label>
  );
  const items = w.jobs.filter((j) => {
    const d = j.data;
    return (
      (tab !== 'saved' || w.saved.includes(j.id)) &&
      (!category || d.category.includes(category)) &&
      (!opportunity || opportunity === d.opportunity) &&
      matches(
        [
          j.company,
          d.title,
          d.department,
          d.skills,
          d.location,
          d.requirements,
          d.description,
          term(j.state),
        ].join(' '),
        query,
      ) &&
      matches(d.location, city) &&
      matches(d.qualification, qual) &&
      matches(d.skills, skill) &&
      matches(j.company, co) &&
      (!deadline || d.deadline <= deadline)
    );
  });
  const candidates = w.applications.filter(
    (a) => (tab !== 'shortlist' || a.state === 'Shortlisted') && (!jobId || jobId === a.job_id),
  );
  const prompts = [...new Set(candidates.flatMap((a) => a.data.questions.map((q) => q.prompt)))];
  const results = candidates.filter(
    (a) =>
      matches([a.data.name, a.company, a.data.title, term(a.state)].join(' '), query) &&
      ((!question && !answer) ||
        a.data.questions.some(
          (q) =>
            (!question || q.prompt === question) &&
            a.data.answers[q.id]?.some((o) => matches(term(o), answer)),
        )),
  );

  return (
    <div className="hire hire-stack">
      <div className="hire-row">
        <h1>{employer ? l('Recruitment', 'Pengambilan') : l('Opportunities', 'Peluang')}</h1>
        <button disabled={busy} onClick={refresh}>
          <RefreshCw size={16} />
          {l('Refresh', 'Muat semula')}
        </button>
      </div>
      <nav className="hire-tabs">
        {tabs.map(([k, v]) => (
          <button
            key={k}
            aria-current={tab === k ? 'page' : undefined}
            onClick={() => {
              setTab(k);
              go('');
              reset();
            }}
          >
            {v}
            {k === 'applications' && !employer && w.applications.some((a) => !a.data.readAt) && (
              <span>{l('New', 'Baharu')}</span>
            )}
          </button>
        ))}
      </nav>
      {message && (
        <div role="status" className="hire-success">
          {message}
        </div>
      )}
      {!w.eligible && (
        <p className="hire-error">
          {employer
            ? l(
                'Current verification and an LOI are required to recruit.',
                'Pengesahan semasa dan LOI diperlukan untuk pengambilan.',
              )
            : problem('consent', locale)}
        </p>
      )}
      {(id || mode !== 'view') && (
        <div>
          <button onClick={() => go('')}>
            <ArrowLeft size={16} />
            {l('Back to list', 'Kembali ke senarai')}
          </button>
        </div>
      )}
      {mode !== 'view' && employer ? (
        <JobEditor
          desk={desk}
          job={listing}
          company={company}
          duplicate={mode === 'duplicate'}
          cancel={() => go(id)}
          done={() => done(l('Advertisement saved', 'Iklan disimpan'))}
        />
      ) : id ? (
        listing ? (
          <JobInfo
            key={id}
            desk={desk}
            j={listing}
            employer={employer}
            edit={(dup) => {
              setMode(dup ? 'duplicate' : 'edit');
              window.scrollTo({ top: 0 });
            }}
            done={done}
          />
        ) : app ? (
          <ApplicationDetail key={app.id + '-' + app.version} desk={desk} a={app} />
        ) : (
          <Empty>{l('This record is no longer available.', 'Rekod tidak lagi tersedia.')}</Empty>
        )
      ) : (
        <section className="hire-panel hire-stack">
          <div className="hire-row">
            <h2>
              {tabs.find((t) => t[0] === tab)?.[1]} · {jobs ? items.length : results.length}
            </h2>
            {employer && jobs && (
              <button className="primary" disabled={!w.eligible} onClick={() => setMode('new')}>
                <Plus size={17} />
                {l('New advertisement', 'Iklan baharu')}
              </button>
            )}
          </div>
          {jobs && employer && (
            <p>
              {l(
                'Published jobs accept direct applications. Hiring requests go privately to the career centre.',
                'Iklan diterbitkan menerima permohonan terus. Permintaan pengambilan dihantar secara peribadi ke pusat kerjaya.',
              )}
            </p>
          )}
          <div className="hire-grid">
            {fields(
              jobs
                ? l('Search jobs or companies', 'Cari jawatan atau syarikat')
                : l('Search by name, job or status', 'Cari nama, jawatan atau status'),
              query,
              search,
            )}
            {jobs ? (
              <Select
                locale={locale}
                value={opportunity}
                options={opportunities}
                label={l('Opportunity type', 'Jenis peluang')}
                placeholder={l('All types', 'Semua jenis')}
                change={type}
              />
            ) : (
              employer && (
                <label>
                  {l('Advertisement', 'Iklan')}
                  <select
                    value={jobId}
                    onChange={(e) => {
                      filterJob(e.target.value);
                      prompt('');
                      value('');
                    }}
                  >
                    <option value="">{l('All jobs', 'Semua jawatan')}</option>
                    {w.jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.data.title}
                      </option>
                    ))}
                  </select>
                </label>
              )
            )}
          </div>
          {jobs ? (
            <details>
              <summary>{l('More filters', 'Lagi penapis')}</summary>
              <div className="hire-grid">
                <Select
                  locale={locale}
                  label={l('Discipline', 'Bidang')}
                  value={category}
                  change={discipline}
                  options={categories}
                  placeholder={l('Any', 'Semua')}
                />
                {fields(l('Location', 'Lokasi'), city, place)}
                {fields(l('Skills', 'Kemahiran'), skill, competency)}
                {fields(l('Qualification', 'Kelayakan'), qual, level)}
                {fields(l('Company', 'Syarikat'), co, firm)}
                {fields(l('Closing by', 'Tutup sebelum'), deadline, by, 'date')}
              </div>
            </details>
          ) : (
            employer && (
              <div className="hire-grid">
                <Select
                  locale={locale}
                  label={l('Screening question', 'Soalan saringan')}
                  options={prompts}
                  value={question}
                  change={prompt}
                  placeholder={l('All questions', 'Semua soalan')}
                />
                {fields(l('Answer contains', 'Jawapan mengandungi'), answer, value)}
              </div>
            )
          )}
          {[category, opportunity, city, skill, qual, co, deadline, query, question, answer, jobId].some(
            Boolean,
          ) && (
            <div>
              <button onClick={reset}>{l('Clear filters', 'Kosongkan penapis')}</button>
            </div>
          )}
          {jobs ? (
            items.length ? (
              items.map((j) => (
                <button className="hire-list" key={j.id} onClick={() => go(j.id)}>
                  <span>
                    <strong>{j.data.title}</strong>
                    <small>
                      {[
                        employer ? j.data.category : j.company,
                        j.data.location,
                        term(j.data.opportunity),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <span>
                    {employer ? term(j.state) : j.data.category}
                    <small>
                      {j.data.deadline && date(j.data.deadline)}{' '}
                      {j.state === 'Published' && !j.active && l('Inactive', 'Tidak aktif')}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))
            ) : (
              <Empty>{l('No advertisements to show.', 'Tiada iklan untuk dipaparkan.')}</Empty>
            )
          ) : results.length ? (
            results.map((a) => (
              <button className="hire-list" key={a.id} onClick={() => go(a.id)}>
                <span>
                  <strong>{employer ? a.data.name : a.data.title}</strong>
                  <small>
                    {employer ? a.data.title : a.company} · {date(a.created_at)}
                  </small>
                </span>
                <span>
                  {term(a.state)}
                  {!employer && !a.data.readAt && <small>{l('New update', 'Kemas kini baharu')}</small>}
                </span>
                <ChevronRight size={18} />
              </button>
            ))
          ) : (
            <Empty>{l('No matching applications.', 'Tiada permohonan sepadan.')}</Empty>
          )}
        </section>
      )}
    </div>
  );
}
