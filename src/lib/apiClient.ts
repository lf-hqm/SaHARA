import type {
  AnalyticsSummary,
  Company,
  DemandStatus,
  EmployerDemand,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  Referral,
  ReferralStatus,
  UserRole,
} from '../shared/types';
import type {
  ExtendedGraduateProfileFields,
  ProfessionalReferenceEntry,
  ResumeLanguage,
  ResumePreferences,
} from '../shared/profileContracts';
import type { StoredResumePreferencesStatus } from '../shared/profileFoundation';
import {
  validateExtendedProfileApiEnvelope,
  validateReferencesApiEnvelope,
  validateResumePreferencesApiEnvelope,
} from '../shared/resumeBuilder';

export interface ExtendedProfileResponse extends Required<ExtendedGraduateProfileFields> {
  updated_at: string;
}

export interface PrivateReferencesResponse {
  references: ProfessionalReferenceEntry[];
  updated_at: string | null;
}

export interface ResumePreferencesResponse {
  preferences: ResumePreferences;
  updated_at: string | null;
  status: StoredResumePreferencesStatus;
  stored_schema_version: number | null;
}

// Keep auth token strictly in memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  details?: string[];
  field?: string;
  code?: string;
  constructor(
    message: string,
    status: number,
    details?: string[],
    field?: string,
    code?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.field = field;
    this.code = code;
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(
      'Unable to connect to SaHARA right now. Please check your connection and try again.',
      0
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : await res.text().catch(() => '');

  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data && typeof data.error === 'string'
        ? data.error
        : 'We could not complete that action. Please try again.';
    const details =
      typeof data === 'object' && data && 'errors' in data && Array.isArray(data.errors)
        ? (data.errors as string[])
        : undefined;
    const field =
      typeof data === 'object' &&
      data &&
      'field' in data &&
      typeof (data as { field?: unknown }).field === 'string'
        ? (data as { field: string }).field
        : undefined;
    const code =
      typeof data === 'object' &&
      data &&
      'code' in data &&
      typeof (data as { code?: unknown }).code === 'string'
        ? (data as { code: string }).code
        : undefined;
    throw new ApiError(message, res.status, details, field, code);
  }

  return data as T;
}

export interface AuthResponse {
  token?: string;
  user: PublicUser | null;
  profile: GraduateProfile | null;
  company?: Company | null;
}

export const api = {
  async getHealth(): Promise<HealthResponse> {
    const res = await fetch('/api/health', {
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
    });
    const data = (await res.json().catch(() => null)) as HealthResponse | null;
    if (data && typeof data === 'object' && 'storage_mode' in data) {
      return data;
    }
    throw new ApiError('Unable to verify service health right now.', res.status);
  },

  async getMe(): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/me');
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async registerGraduate(payload: Record<string, unknown>): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async enterDemo(role: UserRole, options: { fresh?: boolean } = {}): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role, fresh: Boolean(options.fresh) }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async switchDemoRole(role: UserRole): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role, fresh: false }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async resetDemoData(): Promise<AuthResponse & { ok: boolean }> {
    return request<AuthResponse & { ok: boolean }>('/api/auth/demo/reset', {
      method: 'POST',
    });
  },

  async logout(): Promise<void> {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  async listGraduates(params: Record<string, string> = {}): Promise<GraduateProfile[]> {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v && v.trim() !== '')
    ).toString();
    const res = await request<{ graduates: GraduateProfile[] }>(
      `/api/graduates${qs ? `?${qs}` : ''}`
    );
    return res.graduates;
  },

  async updateGraduate(
    id: string,
    payload: Partial<GraduateProfile>
  ): Promise<GraduateProfile> {
    const res = await request<{ profile: GraduateProfile }>(`/api/graduates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.profile;
  },

  async patchGraduate(
    id: string,
    payload: Partial<GraduateProfile>
  ): Promise<GraduateProfile> {
    const res = await request<{ profile: GraduateProfile }>(`/api/graduates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.profile;
  },

  async getGraduateExtended(id: string): Promise<ExtendedProfileResponse> {
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/extended`
    );
    const validated = validateExtendedProfileApiEnvelope(res, { requireEnvelope: true });
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid extended profile response from server.', 502);
    }
    return validated.value;
  },

  async patchGraduateExtended(
    id: string,
    payload: Partial<ExtendedGraduateProfileFields>
  ): Promise<ExtendedProfileResponse> {
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/extended`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const validated = validateExtendedProfileApiEnvelope(res, { requireEnvelope: true });
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid extended profile response from server.', 502);
    }
    return validated.value;
  },

  async getGraduateReferences(id: string): Promise<PrivateReferencesResponse> {
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/references`
    );
    const validated = validateReferencesApiEnvelope(res);
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid professional references response from server.', 502);
    }
    return validated.value;
  },

  async patchGraduateReferences(
    id: string,
    professional_references: ProfessionalReferenceEntry[]
  ): Promise<PrivateReferencesResponse> {
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/references`,
      {
        method: 'PATCH',
        body: JSON.stringify({ professional_references }),
      }
    );
    const validated = validateReferencesApiEnvelope(res);
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid professional references response from server.', 502);
    }
    return validated.value;
  },

  async getGraduateResumePreferences(
    id: string,
    fallbackLang: ResumeLanguage = 'en'
  ): Promise<ResumePreferencesResponse> {
    const langParam = fallbackLang === 'bm' ? 'bm' : 'en';
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/resume-preferences?lang=${langParam}`
    );
    const validated = validateResumePreferencesApiEnvelope(res, langParam);
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid resume preferences response from server.', 502);
    }
    return validated.value;
  },

  async patchGraduateResumePreferences(
    id: string,
    preferences: ResumePreferences,
    expectedUpdatedAt?: string | null
  ): Promise<ResumePreferencesResponse> {
    const payload: {
      preferences: ResumePreferences;
      expected_updated_at?: string | null;
    } = { preferences };
    if (expectedUpdatedAt !== undefined) {
      payload.expected_updated_at = expectedUpdatedAt;
    }
    const res = await request<unknown>(
      `/api/graduates/${encodeURIComponent(id)}/resume-preferences`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const validated = validateResumePreferencesApiEnvelope(res, preferences.language);
    if (!validated.valid || !validated.value) {
      throw new ApiError('Invalid resume preferences response from server.', 502);
    }
    return validated.value;
  },

  async listCompanies(): Promise<Company[]> {
    const res = await request<{ companies: Company[] }>('/api/companies');
    return res.companies;
  },

  async createCompany(payload: {
    name: string;
    industry_sector: string;
    location: string;
    contact_person: string;
    contact_email: string;
    contact_phone?: string;
  }): Promise<Company> {
    const res = await request<{ company: Company }>('/api/companies', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.company;
  },

  async reviewCompany(
    id: string,
    payload:
      | {
          action: 'approve';
          background_checked: boolean;
          loi_reference: string;
          reviewed_by: string;
          safety_scope_notes: string;
        }
      | {
          action: 'revoke';
          revocation_reason: string;
          reviewed_by?: string;
        }
      | { action: 'reopen_pending' }
  ): Promise<Company> {
    const res = await request<{ company: Company }>(`/api/companies/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.company;
  },

  async listReferrals(): Promise<Referral[]> {
    const res = await request<{ referrals: Referral[] }>('/api/referrals');
    return res.referrals;
  },

  async createReferral(payload: {
    demand_id?: string;
    graduate_id: string;
    company_id: string;
    recommended_position: string;
    cedec_notes: string;
  }): Promise<Referral> {
    const res = await request<{ referral: Referral }>('/api/referrals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.referral;
  },

  async updateReferral(
    id: string,
    payload: {
      status: ReferralStatus;
      employer_notes?: string;
      cedec_notes?: string;
    }
  ): Promise<Referral> {
    const res = await request<{ referral: Referral }>(`/api/referrals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.referral;
  },

  async listDemands(): Promise<EmployerDemand[]> {
    const res = await request<{ demands: EmployerDemand[] }>('/api/demands');
    return res.demands;
  },

  async createDemand(payload: {
    opportunity_type?: string;
    workplace_location?: string;
    job_title: string;
    headcount: number;
    required_qualification: string;
    technical_skills: string[];
    expected_intake_date: string;
    salary_range?: string;
    language_requirements?: string;
    additional_notes?: string;
  }): Promise<EmployerDemand> {
    const res = await request<{ demand: EmployerDemand }>('/api/demands', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.demand;
  },

  async updateDemandStatus(id: string, status: DemandStatus): Promise<EmployerDemand> {
    const res = await request<{ demand: EmployerDemand }>(`/api/demands/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.demand;
  },

  async getAnalytics(): Promise<{
    analytics?: AnalyticsSummary;
    employer_summary?: {
      incoming_referrals: number;
      under_review: number;
      scheduled_interviews: number;
      active_hiring_requests: number;
      verification_status: string;
      loi_reference: string;
    };
  }> {
    return request('/api/analytics');
  },

  async downloadGraduatesCsv(params: Record<string, string> = {}): Promise<string> {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v && v.trim() !== '')
    ).toString();
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (inMemoryToken) {
      headers.Authorization = `Bearer ${inMemoryToken}`;
    }
    const res = await fetch(`/api/export/csv${qs ? `?${qs}` : ''}`, {
      headers,
      credentials: 'same-origin',
    });
    if (!res.ok) {
      throw new ApiError('Could not export the CSV report right now. Please try again.', res.status);
    }
    return await res.text();
  },
};
