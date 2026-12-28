import { resolveActiveStorageMode, supabaseFetch, DuplicateRecordError } from './db.ts';
import type { Application, Job, ReferralExtra, Relationship, Stage } from '../shared/recruitment.ts';
import type { InMemoryStore } from './seedData.ts';

interface Tables {
  recruitment_jobs: Job;
  recruitment_applications: Application;
  recruitment_referrals: ReferralExtra;
  recruitment_contacts: { id: string; version: number; stage: Relationship };
  recruitment_saved: {
    id: string;
    version: number;
    graduate_id: string;
    job_id: string;
    saved: boolean;
  };
}
type Table = keyof Tables;
type Records = { [K in Table]: Tables[K][] };
// Lifecycle follows the existing demo store, including reset, expiry, and switching roles.
const stores = new WeakMap<InMemoryStore, Records>();
function memory(store: InMemoryStore): Records {
  let rows = stores.get(store);
  if (!rows) {
    rows = {
      recruitment_jobs: [],
      recruitment_applications: [],
      recruitment_referrals: [],
      recruitment_contacts: [],
      recruitment_saved: [],
    };
    stores.set(store, rows);
  }
  return rows;
}
export function recruitmentEnabled() {
  return resolveActiveStorageMode().mode === 'memory' || process.env.SAHARA_RECRUITMENT === '1';
}
export async function directoryStages(): Promise<Stage[]> {
  const active = resolveActiveStorageMode();
  if (active.mode === 'memory')
    return active.store.graduates.map(({ id }) => ({
      id,
      academic_stage: active.store.extendedProfiles[id]?.academic_stage ?? null,
      opportunity_preference: active.store.extendedProfiles[id]?.opportunity_preference ?? null,
    }));
  return supabaseFetch<Stage[]>('graduate_profiles', {
    query: 'select=id,academic_stage,opportunity_preference&order=id',
  });
}
const columns: Record<Table, string> = {
  recruitment_jobs: 'id,company_id,state,version,data,updated_at',
  recruitment_applications: 'id,job_id,company_id,graduate_id,state,version,data,created_at,updated_at',
  recruitment_referrals: 'id,version,data',
  recruitment_contacts: 'id,version,stage',
  recruitment_saved: 'id,version,graduate_id,job_id,saved',
};
// A zero-row read checks PostgREST column visibility without fetching personal data.
let schemaCheck: Promise<void> | undefined;
export async function verifyRecruitmentSchema() {
  if (resolveActiveStorageMode().mode === 'memory' || !recruitmentEnabled()) return;
  if (!schemaCheck) {
    const required = {
      ...columns,
      referrals: 'demand_id',
      employer_demands: 'opportunity_type,workplace_location',
      graduate_profiles: 'academic_stage,opportunity_preference',
    };
    schemaCheck = Promise.all(
      Object.entries(required).map(([table, fields]) =>
        supabaseFetch(table, { query: 'select=' + fields + '&limit=0' }),
      ),
    )
      .then(() => undefined)
      .catch((error) => {
        schemaCheck = undefined;
        throw error;
      });
  }
  return schemaCheck;
}
// Only server-owned keys are used for filters. Never forward a client PostgREST expression.
export async function rows<K extends Table>(
  table: K,
  filter: Partial<Record<'id' | 'company_id' | 'graduate_id' | 'job_id', string>> = {},
): Promise<Tables[K][]> {
  const active = resolveActiveStorageMode();
  const pairs = Object.entries(filter);
  if (active.mode === 'memory') {
    const all: Tables[K][] = memory(active.store)[table];
    return structuredClone(all.filter((r) => pairs.every(([k, v]) => r[k as keyof typeof r] === v)));
  }
  const query = new URLSearchParams({ select: columns[table], order: 'id' });
  for (const [k, v] of pairs) query.set(k, 'eq.' + v);
  const result: Tables[K][] = [];
  for (;;) {
    query.set('limit', '200');
    query.set('offset', String(result.length));
    const page = await supabaseFetch<Tables[K][]>(table, { query: query.toString() });
    result.push(...page);
    if (page.length < 200) return result;
  }
}
export async function save<K extends Table>(table: K, row: Tables[K]) {
  const active = resolveActiveStorageMode();
  const insert = row.version === 1;
  if (active.mode === 'memory') {
    const list: Tables[K][] = memory(active.store)[table];
    const at = list.findIndex((x) => x.id === row.id);
    if (insert) {
      if (at >= 0) throw new DuplicateRecordError('Duplicate');
      if (table === 'recruitment_applications') {
        const app = row as Application;
        if (
          memory(active.store).recruitment_applications.some(
            (a) => a.graduate_id === app.graduate_id && a.job_id === app.job_id,
          )
        )
          throw new DuplicateRecordError('Duplicate application');
        const job = memory(active.store).recruitment_jobs.find((j) => j.id === app.job_id);
        if (!job || job.version !== app.data.jobVersion || job.state !== 'Published')
          throw new DuplicateRecordError('Changed');
      }
      list.push(structuredClone(row));
    } else {
      if (at < 0 || list[at].version !== row.version - 1) throw new DuplicateRecordError('Changed');
      list[at] = structuredClone(row);
    }
    return;
  }
  const condition = insert
    ? ''
    : '&id=eq.' + encodeURIComponent(row.id) + '&version=eq.' + (row.version - 1);
  const written = await supabaseFetch<{ id: string }[]>(table, {
    method: insert ? 'POST' : 'PATCH',
    query: 'select=id' + condition,
    body: row,
    prefer: 'return=representation',
  });
  if (written.length !== 1) throw new DuplicateRecordError('Changed');
}
