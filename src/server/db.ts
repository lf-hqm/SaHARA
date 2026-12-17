import type {
  Company,
  EmployerDemand,
  GraduateProfile,
  Referral,
} from '../shared/types';
import { createDemoSeedStore, type InMemoryStore, type StoredUser } from './seedData';

export class DatabaseUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  if (/^(MY_|YOUR_|REPLACE_|PLACEHOLDER)/i.test(url) || /^(MY_|YOUR_|REPLACE_|PLACEHOLDER)/i.test(key)) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
    if (parsed.hostname.includes('your-project') || parsed.hostname === 'example.com') {
      return null;
    }
  } catch {
    return null;
  }
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function getStorageModeInfo(): {
  storage_mode: 'supabase' | 'demo_memory';
  storage_label: string;
  is_demo_mode: boolean;
} {
  if (isSupabaseConfigured()) {
    return {
      storage_mode: 'supabase',
      storage_label: 'Your information is saved securely',
      is_demo_mode: false,
    };
  }
  return {
    storage_mode: 'demo_memory',
    storage_label: 'Demo Mode — Sample Data Only',
    is_demo_mode: true,
  };
}

let memoryStore: InMemoryStore | null = null;
function getMemoryStore(): InMemoryStore {
  if (!memoryStore) {
    memoryStore = createDemoSeedStore();
  }
  return memoryStore;
}

async function supabaseFetch<T>(
  table: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    query?: string;
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new DatabaseUnavailableError('Persistent database is not configured.');
  }
  const url = `${cfg.url}/rest/v1/${table}${options.query ? `?${options.query}` : ''}`;
  const headers: Record<string, string> = {
    apikey: cfg.key,
    Authorization: `Bearer ${cfg.key}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new DatabaseUnavailableError(
      'Unable to reach the configured database right now. Please try again shortly.'
    );
  }

  if (!response.ok) {
    throw new DatabaseUnavailableError(
      'The database could not complete this request. Please check your configuration or try again.'
    );
  }

  if (response.status === 204) {
    return [] as unknown as T;
  }
  return (await response.json()) as T;
}

export const db = {
  // ---- USERS ----
  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<StoredUser[]>('users', {
        query: `email=eq.${encodeURIComponent(normalized)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    const store = getMemoryStore();
    return store.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  async findUserById(id: string): Promise<StoredUser | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<StoredUser[]>('users', {
        query: `id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    const store = getMemoryStore();
    return store.users.find((u) => u.id === id) || null;
  },

  async createUser(user: StoredUser): Promise<StoredUser> {
    if (isSupabaseConfigured()) {
      const { is_demo: _ignored, ...dbUser } = user;
      const rows = await supabaseFetch<StoredUser[]>('users', {
        method: 'POST',
        body: dbUser,
        prefer: 'return=representation',
      });
      return rows[0] || user;
    }
    const store = getMemoryStore();
    store.users.push(user);
    return user;
  },

  // ---- GRADUATES ----
  async listGraduates(): Promise<GraduateProfile[]> {
    if (isSupabaseConfigured()) {
      return await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: 'select=*&order=updated_at.desc',
      });
    }
    return [...getMemoryStore().graduates].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at)
    );
  },

  async findGraduateById(id: string): Promise<GraduateProfile | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: `id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    return getMemoryStore().graduates.find((g) => g.id === id) || null;
  },

  async findGraduateByUserId(userId: string): Promise<GraduateProfile | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: `user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    return getMemoryStore().graduates.find((g) => g.user_id === userId) || null;
  },

  async upsertGraduate(profile: GraduateProfile): Promise<GraduateProfile> {
    if (isSupabaseConfigured()) {
      const { is_masked_preview: _ignored, ...dbProfile } = profile;
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        method: 'POST',
        query: 'on_conflict=user_id',
        body: dbProfile,
        prefer: 'resolution=merge-duplicates,return=representation',
      });
      return rows[0] || profile;
    }
    const store = getMemoryStore();
    const idx = store.graduates.findIndex(
      (g) => g.id === profile.id || g.user_id === profile.user_id
    );
    if (idx >= 0) {
      store.graduates[idx] = profile;
    } else {
      store.graduates.push(profile);
    }
    return profile;
  },

  // ---- COMPANIES ----
  async listCompanies(): Promise<Company[]> {
    if (isSupabaseConfigured()) {
      return await supabaseFetch<Company[]>('companies', {
        query: 'select=*&order=created_at.desc',
      });
    }
    return [...getMemoryStore().companies].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async findCompanyById(id: string): Promise<Company | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<Company[]>('companies', {
        query: `id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    return getMemoryStore().companies.find((c) => c.id === id) || null;
  },

  async createCompany(company: Company): Promise<Company> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<Company[]>('companies', {
        method: 'POST',
        body: company,
        prefer: 'return=representation',
      });
      return rows[0] || company;
    }
    getMemoryStore().companies.unshift(company);
    return company;
  },

  async updateCompany(id: string, patch: Partial<Company>): Promise<Company | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<Company[]>('companies', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const store = getMemoryStore();
    const idx = store.companies.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    store.companies[idx] = { ...store.companies[idx], ...patch };
    return store.companies[idx];
  },

  // ---- REFERRALS ----
  async listReferrals(): Promise<Referral[]> {
    if (isSupabaseConfigured()) {
      return await supabaseFetch<Referral[]>('referrals', {
        query: 'select=*&order=referred_at.desc',
      });
    }
    return [...getMemoryStore().referrals].sort((a, b) =>
      b.referred_at.localeCompare(a.referred_at)
    );
  },

  async findReferralById(id: string): Promise<Referral | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<Referral[]>('referrals', {
        query: `id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      });
      return rows[0] || null;
    }
    return getMemoryStore().referrals.find((r) => r.id === id) || null;
  },

  async createReferral(referral: Referral): Promise<Referral> {
    if (isSupabaseConfigured()) {
      const dbRef = {
        id: referral.id,
        graduate_id: referral.graduate_id,
        company_id: referral.company_id,
        recommended_position: referral.recommended_position,
        status: referral.status,
        cedec_notes: referral.cedec_notes,
        employer_notes: referral.employer_notes,
        referred_by: referral.referred_by,
        referred_at: referral.referred_at,
        updated_at: referral.updated_at,
      };
      const rows = await supabaseFetch<Referral[]>('referrals', {
        method: 'POST',
        body: dbRef,
        prefer: 'return=representation',
      });
      return rows[0] || referral;
    }
    getMemoryStore().referrals.unshift(referral);
    return referral;
  },

  async updateReferral(id: string, patch: Partial<Referral>): Promise<Referral | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<Referral[]>('referrals', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const store = getMemoryStore();
    const idx = store.referrals.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    store.referrals[idx] = { ...store.referrals[idx], ...patch };
    return store.referrals[idx];
  },

  // ---- EMPLOYER DEMANDS (HIRING REQUESTS) ----
  async listDemands(): Promise<EmployerDemand[]> {
    if (isSupabaseConfigured()) {
      return await supabaseFetch<EmployerDemand[]>('employer_demands', {
        query: 'select=*&order=created_at.desc',
      });
    }
    return [...getMemoryStore().demands].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async createDemand(demand: EmployerDemand): Promise<EmployerDemand> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<EmployerDemand[]>('employer_demands', {
        method: 'POST',
        body: demand,
        prefer: 'return=representation',
      });
      return rows[0] || demand;
    }
    getMemoryStore().demands.unshift(demand);
    return demand;
  },

  async updateDemand(id: string, patch: Partial<EmployerDemand>): Promise<EmployerDemand | null> {
    if (isSupabaseConfigured()) {
      const rows = await supabaseFetch<EmployerDemand[]>('employer_demands', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const store = getMemoryStore();
    const idx = store.demands.findIndex((d) => d.id === id);
    if (idx < 0) return null;
    store.demands[idx] = { ...store.demands[idx], ...patch };
    return store.demands[idx];
  },
};
