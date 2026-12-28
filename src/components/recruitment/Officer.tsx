import React, { useState } from 'react';
import { api, ApiError } from '../../lib/apiClient';
import { canReceiveReferral } from '../../shared/logic';
import type { Company, EmployerDemand, GraduateProfile } from '../../shared/types';
import { ACADEMIC_STAGE_LABELS, OPPORTUNITY_PREFERENCE_LABELS } from '../../shared/profileContracts';
import { type Desk, Select, useProtectDraft } from './common';

export function StageFilters({
  desk,
  stage,
  setStage,
  preference,
  setPreference,
}: {
  desk: Desk;
  stage: string;
  setStage: (s: string) => void;
  preference: string;
  setPreference: (s: string) => void;
}) {
  const { locale, l } = desk;
  return (
    <>
      {[ACADEMIC_STAGE_LABELS, OPPORTUNITY_PREFERENCE_LABELS].map((list, i) => (
        <select
          key={i}
          className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm"
          aria-label={
            i
              ? l('Opportunity preference', 'Pilihan peluang')
              : l('Academic stage', 'Peringkat akademik')
          }
          value={i ? preference : stage}
          onChange={(e) => (i ? setPreference : setStage)(e.target.value)}
        >
          <option value="">
            {i
              ? l('All opportunity preferences', 'Semua pilihan peluang')
              : l('All academic stages', 'Semua peringkat akademik')}
          </option>
          {Object.entries(list).map(([k, v]) => (
            <option key={k} value={k}>
              {v[locale]}
            </option>
          ))}
        </select>
      ))}
    </>
  );
}
export function RelationshipField({ desk, company }: { desk: Desk; company: Company }) {
  if (!desk.data?.enabled || company.verification_status !== 'pending') return null;
  return (
    <div className="hire">
      <Select
        locale={desk.locale}
        label={desk.l('Relationship · unverified', 'Hubungan · belum disahkan')}
        placeholder={desk.l('Select stage', 'Pilih peringkat')}
        value={desk.data.relationships[company.id] || ''}
        options={['Initial enquiry', 'Informal relationship', 'Documentation pending']}
        change={(stage) => {
          if (stage) void desk.post('relationship', { company: company.id, stage });
        }}
      />
    </div>
  );
}
export function RequestDetail({ desk, d }: { desk: Desk; d: EmployerDemand }) {
  const { l, date, term } = desk;
  return (
    <details className="hire hire-detail">
      <summary>
        {l('Request details', 'Butiran permintaan')} · {date(d.created_at)}
      </summary>
      <p>
        {d.company_name} · {d.job_title} · {d.headcount} {l('positions', 'jawatan')}
      </p>
      <p>
        {d.opportunity_type
          ? term(d.opportunity_type)
          : l('Type not specified', 'Jenis tidak dinyatakan')}{' '}
        · {d.workplace_location || l('Location not specified', 'Lokasi tidak dinyatakan')}
      </p>
      <p>
        {[d.required_qualification, ...d.technical_skills, d.language_requirements, d.salary_range]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>{d.additional_notes}</p>
    </details>
  );
}
type BulkProps = {
  desk: Desk;
  people: GraduateProfile[];
  companies: Company[];
  requests: EmployerDemand[];
  initial: string;
  reload: () => Promise<void>;
};
export function BatchReferrals({ desk, people, companies, requests, initial, reload }: BulkProps) {
  const { l, locale } = desk;
  const [selected, choose] = useState<string[]>([]),
    [target, setTarget] = useState(initial),
    [position, setPosition] = useState(''),
    [notes, setNotes] = useState('');
  const [report, setReport] = useState<string[]>([]),
    [working, setWorking] = useState(false);
  const companyList = companies.filter(canReceiveReferral);
  const list = requests.filter(
    (d) => d.status !== 'Fulfilled' && companyList.some((c) => c.id === d.company_id),
  );
  const demand = list.find((d) => d.id === target);
  const company = companyList.find((c) => c.id === (demand?.company_id || target));
  const job = demand?.job_title || position.trim();
  const stages = new Map(desk.data?.stages.map((s) => [s.id, s]));
  const candidates = people.map((person) => {
    const skills = new Set(
      [...(person.technical_skills || []), ...(person.practical_skills || [])].map((s) =>
        s.trim().toLowerCase(),
      ),
    );
    const matches =
      demand?.technical_skills.filter((skill) => skills.has(skill.trim().toLowerCase())) || [];
    const preference = stages.get(person.id)?.opportunity_preference;
    const training = ['Industrial training', 'Internship'].includes(demand?.opportunity_type || '');
    const qualification =
      !!person.qualification_level &&
      demand?.required_qualification?.toLowerCase().includes(person.qualification_level.toLowerCase());
    const aligned = training && (preference === 'internship' || preference === 'open_to_multiple');
    const reasons = [
      ...matches,
      qualification ? person.qualification_level : '',
      aligned ? l('Open to training', 'Berminat latihan') : '',
    ].filter(Boolean);
    return { person, reasons };
  });
  if (demand) candidates.sort((a, b) => b.reasons.length - a.reasons.length);
  const chosen = people.filter((p) => selected.includes(p.id) && p.account_consent);
  useProtectDraft(!!notes || !!position || !!selected.length, locale);
  async function send() {
    if (
      working ||
      !company ||
      !chosen.length ||
      !window.confirm(
        l('Confirm referrals', 'Sahkan rujukan') +
          ' · ' +
          company.name +
          '\n' +
          job +
          '\n' +
          chosen.map((g) => g.full_name).join('\n'),
      )
    )
      return;
    setWorking(true);
    setReport([]);
    const results: string[] = [],
      retry: string[] = [];
    let success = 0,
      skipped = 0;
    for (const p of chosen) {
      try {
        await api.createReferral({
          demand_id: demand?.id,
          company_id: company.id,
          graduate_id: p.id,
          recommended_position: job,
          cedec_notes: notes,
        });
        results.push(p.full_name + ' · ' + l('Sent', 'Dihantar'));
        success++;
      } catch (error) {
        const duplicate = error instanceof ApiError && error.status === 409;
        if (duplicate) skipped++;
        else retry.push(p.id);
        results.push(
          p.full_name +
            ' · ' +
            (duplicate
              ? l('Skipped duplicate', 'Pendua dilangkau')
              : l(
                  'Failed. Check consent and verification.',
                  'Gagal. Semak persetujuan dan pengesahan.',
                )),
        );
      }
    }
    const summary =
      success +
      ' ' +
      l('sent', 'dihantar') +
      ' · ' +
      skipped +
      ' ' +
      l('skipped', 'dilangkau') +
      ' · ' +
      (chosen.length - success - skipped) +
      ' ' +
      l('failed', 'gagal');
    setReport([summary, ...results]);
    choose(retry);
    setWorking(false);
    if (!retry.length) {
      setNotes('');
      setPosition('');
    }
    if (success) await reload();
  }
  return (
    <details className="hire hire-panel" open={!!initial || undefined}>
      <summary>
        {l('Refer candidates from these results', 'Rujuk calon daripada keputusan ini')} ·{' '}
        {chosen.length}
      </summary>
      <fieldset disabled={working} data-editing className="hire-stack">
        <label>
          {l('Hiring request or verified company', 'Permintaan atau syarikat disahkan')}
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{l('Choose a destination', 'Pilih destinasi')}</option>
            {list.map((d) => (
              <option key={d.id} value={d.id}>
                {d.job_title} · {d.company_name}
              </option>
            ))}
            {companyList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {!demand && (
          <label>
            {l('Recommended position', 'Jawatan disyorkan')}
            <input maxLength={120} value={position} onChange={(e) => setPosition(e.target.value)} />
          </label>
        )}
        <div className="hire-checklist">
          {demand && (
            <p>
              {l(
                'Ordered by matching skills, qualification and training preference. Check availability before referring.',
                'Disusun mengikut kemahiran, kelayakan dan pilihan latihan yang sepadan. Semak ketersediaan sebelum merujuk.',
              )}
            </p>
          )}
          {candidates.map(({ person: g, reasons }) => (
            <label className="hire-check" key={g.id}>
              <input
                type="checkbox"
                disabled={!g.account_consent}
                checked={selected.includes(g.id)}
                onChange={(e) =>
                  choose(e.target.checked ? [...selected, g.id] : selected.filter((k) => k !== g.id))
                }
              />
              <span>
                {g.full_name} · {g.programme}
                {demand && (
                  <small>
                    {reasons.length ? reasons.join(' · ') : l('No exact match', 'Tiada padanan tepat')} ·{' '}
                    {g.availability || l('Availability unknown', 'Ketersediaan tidak diketahui')}
                  </small>
                )}
              </span>
              {!g.account_consent && l(' · Consent required', ' · Persetujuan diperlukan')}
            </label>
          ))}
        </div>
        <label>
          {l(
            'Recommendation visible to the candidate and employer',
            'Syor yang dilihat calon dan majikan',
          )}
          <textarea value={notes} maxLength={1200} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <button
          className="primary"
          disabled={!company || job.length < 2 || !chosen.length}
          onClick={send}
        >
          {working ? l('Sending…', 'Menghantar…') : l('Review and refer', 'Semak dan rujuk')} (
          {chosen.length})
        </button>
      </fieldset>
      <div role="status">
        {report.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </details>
  );
}
