import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  arrangements,
  categories,
  contracts,
  jobError,
  jobLimits,
  maxQuestions,
  opportunities,
  questionTypes,
  type JobInput,
  type Listing,
  type Question,
} from '../../shared/recruitment';
import { problem, Select, useProtectDraft, type Desk } from './common';

const initial: JobInput = {
  title: '',
  location: '',
  department: '',
  qualification: '',
  skills: '',
  deadline: '',
  start: '',
  duration: '',
  description: '',
  responsibilities: '',
  requirements: '',
  salary: '',
  category: 'STEM',
  opportunity: 'Entry-level job',
  contract: 'Full-time',
  arrangement: 'On-site',
  headcount: 1,
  questions: [],
};
export function JobEditor({
  desk,
  job,
  duplicate,
  done,
  cancel,
  company,
}: {
  desk: Desk;
  job?: Listing;
  duplicate: boolean;
  done: () => void;
  cancel: () => void;
  company: string;
}) {
  const { l, locale, busy, post } = desk;
  const [d, set] = useState<JobInput>(() =>
    !job
      ? initial
      : duplicate
        ? { ...job.data, title: job.data.title.slice(0, 112) + ' (2)', deadline: '', start: '' }
        : job.data,
  );
  const [error, warn] = useState(''),
    [dirty, mark] = useState(false);
  const leave = useProtectDraft(dirty, locale);
  const edit = (patch: Partial<JobInput>) => {
    set({ ...d, ...patch });
    mark(true);
    warn('');
  };
  function question(index: number, patch: Partial<Question>) {
    edit({ questions: d.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) });
  }
  function move(i: number, delta: number) {
    const questions = [...d.questions];
    const [q] = questions.splice(i, 1);
    questions.splice(i + delta, 0, q);
    edit({ questions });
  }
  async function store(publish: boolean) {
    const data = {
      ...d,
      questions: d.questions.map((q) => ({
        ...q,
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()),
      })),
    };
    const issue = jobError(data, publish);
    if (issue) {
      warn(issue);
      return;
    }
    if (
      publish &&
      !window.confirm(
        l(
          'Publish this advertisement to eligible candidates?',
          'Terbitkan iklan ini untuk calon yang layak?',
        ),
      )
    )
      return;
    if (
      await post('jobs', {
        id: duplicate ? undefined : job?.id,
        version: duplicate ? 0 : (job?.version ?? 0),
        state: publish ? 'Published' : 'Draft',
        data,
      })
    )
      done();
  }
  const field = (key: keyof typeof jobLimits, title: string, required = false, large = false) => {
    const props = {
      maxLength: jobLimits[key],
      value: d[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        edit({ [key]: e.target.value }),
    };
    return (
      <label>
        {title}
        {required ? ' *' : ''}
        {large ? <textarea rows={4} {...props} /> : <input {...props} />}
      </label>
    );
  };
  const published = job?.state === 'Published' && !duplicate;
  return (
    <div className="hire-panel hire-stack" data-editing>
      <h2>
        {job && !duplicate
          ? l('Edit advertisement', 'Sunting iklan')
          : l('New advertisement', 'Iklan baharu')}
      </h2>
      <p>
        {company} ·{' '}
        {l(
          'Fields marked * are required to publish. Save a draft with a job title.',
          'Medan * wajib untuk penerbitan. Simpan draf dengan tajuk jawatan.',
        )}
      </p>
      <fieldset disabled={busy} className="hire-stack">
        <div className="hire-grid">
          {field('title', l('Job title', 'Tajuk jawatan'), true)}
          <Select
            locale={locale}
            label={l('Opportunity type', 'Jenis peluang')}
            value={d.opportunity}
            options={opportunities}
            change={(v) => edit({ opportunity: v as JobInput['opportunity'] })}
          />
          <Select
            locale={locale}
            label={l('Discipline', 'Bidang')}
            value={d.category}
            options={categories}
            change={(v) => edit({ category: v as JobInput['category'] })}
          />
          {field('department', l('Department', 'Jabatan'))}
          <Select
            locale={locale}
            label={l('Employment type', 'Jenis pekerjaan')}
            value={d.contract}
            options={contracts}
            change={(v) => edit({ contract: v as JobInput['contract'] })}
          />
          <Select
            locale={locale}
            label={l('Work arrangement', 'Aturan kerja')}
            value={d.arrangement}
            options={arrangements}
            change={(v) => edit({ arrangement: v as JobInput['arrangement'] })}
          />
          {field('location', l('Workplace location', 'Lokasi kerja'), true)}
          <label>
            {l('Headcount', 'Bilangan kekosongan')} *
            <input
              type="number"
              min={1}
              max={500}
              value={d.headcount || ''}
              onChange={(e) => edit({ headcount: Number(e.target.value) })}
            />
          </label>
          {field('salary', l('Salary or allowance (RM)', 'Gaji atau elaun (RM)'))}
          {field('duration', l('Internship duration', 'Tempoh latihan industri'))}
          <label>
            {l('Application deadline', 'Tarikh tutup permohonan')} *
            <input type="date" value={d.deadline} onChange={(e) => edit({ deadline: e.target.value })} />
          </label>
          <label>
            {l('Expected start', 'Tarikh mula dijangka')}
            <input type="date" value={d.start} onChange={(e) => edit({ start: e.target.value })} />
          </label>
        </div>
        {field('description', l('Job description', 'Penerangan jawatan'), true, true)}
        {field('responsibilities', l('Daily responsibilities', 'Tanggungjawab harian'), true, true)}
        {field(
          'requirements',
          l('Specific requirements, including languages', 'Syarat khusus termasuk bahasa'),
          true,
          true,
        )}
        <div className="hire-grid">
          {field('qualification', l('Qualification', 'Kelayakan'), true)}
          {field('skills', l('Skills and competencies', 'Kemahiran dan kompetensi'), true)}
        </div>
        <h3>
          {l('Screening questions', 'Soalan saringan')} · {d.questions.length}/{maxQuestions}
        </h3>
        <p>
          {l(
            'Ask about job requirements only. Earlier applications keep the questions they answered.',
            'Tanya tentang keperluan kerja sahaja. Permohonan lalu mengekalkan soalan asal.',
          )}
        </p>
        {d.questions.map((q, i) => (
          <fieldset key={q.id} className="hire-inset hire-stack">
            <div className="hire-row">
              <b>
                {l('Question', 'Soalan')} {i + 1}
              </b>
              <div className="hire-actions">
                <button disabled={!i} aria-label={l('Move up', 'Ke atas')} onClick={() => move(i, -1)}>
                  <ArrowUp size={16} />
                </button>
                <button
                  disabled={i === d.questions.length - 1}
                  aria-label={l('Move down', 'Ke bawah')}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  aria-label={l('Remove question', 'Buang soalan')}
                  onClick={() => {
                    if (!q.prompt || confirm(l('Remove this question?', 'Buang soalan ini?')))
                      edit({ questions: d.questions.filter((x) => x.id !== q.id) });
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <label>
              {l('Question text', 'Teks soalan')}
              <input
                maxLength={200}
                value={q.prompt}
                onChange={(e) => question(i, { prompt: e.target.value })}
              />
            </label>
            <Select
              locale={locale}
              value={q.type}
              label={l('Answer type', 'Jenis jawapan')}
              options={questionTypes}
              change={(v) =>
                question(i, {
                  type: v as Question['type'],
                  options: v.includes('choice') ? q.options : [],
                })
              }
            />
            {q.type.includes('choice') && (
              <label>
                {l('Choices, one per line', 'Pilihan, satu setiap baris')}
                <textarea
                  rows={3}
                  maxLength={1212}
                  value={q.options.join('\n')}
                  onChange={(e) => question(i, { options: e.target.value.split('\n') })}
                />
              </label>
            )}
            <label className="hire-check">
              <input
                type="checkbox"
                checked={q.required}
                onChange={(e) => question(i, { required: e.target.checked })}
              />
              {l('Required', 'Wajib')}
            </label>
          </fieldset>
        ))}
        <div>
          <button
            disabled={d.questions.length >= maxQuestions}
            onClick={() =>
              edit({
                questions: [
                  ...d.questions,
                  {
                    id: 'q-' + crypto.randomUUID(),
                    prompt: '',
                    type: 'Yes / No',
                    required: false,
                    options: [],
                  },
                ],
              })
            }
          >
            <Plus size={16} />
            {l('Add question', 'Tambah soalan')}
          </button>
        </div>
        {(error || desk.error) && (
          <p role="alert" className="hire-error">
            {problem(error || desk.error, locale)}
          </p>
        )}
        <div className="hire-actions">
          <button className="primary" onClick={() => store(true)}>
            {published ? l('Publish changes', 'Terbitkan perubahan') : l('Publish', 'Terbitkan')}
          </button>
          {!published && <button onClick={() => store(false)}>{l('Save draft', 'Simpan draf')}</button>}
          <button
            onClick={() => {
              if (leave()) cancel();
            }}
          >
            {l('Cancel', 'Batal')}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
